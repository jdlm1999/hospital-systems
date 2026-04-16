import { Injectable, Inject, Logger, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { IAppointmentRequestRepository, APPOINTMENT_REQUEST_REPOSITORY } from '../../domain/repositories/appointment-request.repository.interface';
import { IAppointmentRepository, APPOINTMENT_REPOSITORY } from '../../domain/repositories/appointment.repository.interface';
import { IDoctorRepository, DOCTOR_REPOSITORY } from '../../../doctors/domain/repositories/doctor.repository.interface';
import { IPatientRepository, PATIENT_REPOSITORY } from '../../../patients/domain/repositories/patient.repository.interface';
import { Appointment } from '../../domain/entities/appointment.entity';
import { IEventBus, EVENT_BUS } from '@app/shared/interfaces/event-bus.interface';
import { AppointmentCreatedEvent } from '@app/shared/events/appointment-created.event';
import { AppointmentRequestProcessedEvent } from '@app/shared/events/appointment-request-processed.event';

/**
 * ProcessAppointmentRequestHandler — called by the queue consumer (not CQRS).
 *
 * Runs the full appointment creation flow including pessimistic lock.
 * On success  → marks request COMPLETED, publishes AppointmentCreatedEvent + AppointmentRequestProcessedEvent
 * On failure  → marks request FAILED with reason, publishes AppointmentRequestProcessedEvent
 *
 * This handler is idempotent: if the request is already processed, it skips.
 */
@Injectable()
export class ProcessAppointmentRequestHandler {
  private readonly logger = new Logger(ProcessAppointmentRequestHandler.name);

  constructor(
    @Inject(APPOINTMENT_REQUEST_REPOSITORY) private readonly requestRepo: IAppointmentRequestRepository,
    @Inject(APPOINTMENT_REPOSITORY) private readonly apptRepo: IAppointmentRepository,
    @Inject(DOCTOR_REPOSITORY) private readonly doctorRepo: IDoctorRepository,
    @Inject(PATIENT_REPOSITORY) private readonly patientRepo: IPatientRepository,
    private readonly dataSource: DataSource,
    @Optional() @Inject(EVENT_BUS) private readonly eventBus?: IEventBus,
  ) {}

  async process(requestId: string): Promise<void> {
    const request = await this.requestRepo.findById(requestId);
    if (!request) {
      this.logger.warn(`AppointmentRequest not found: ${requestId} — skipping`);
      return;
    }

    // Idempotency: already processed
    if (!request.isPending) {
      this.logger.warn(`AppointmentRequest ${requestId} already in status ${request.status} — skipping`);
      return;
    }

    try {
      const doctor = await this.doctorRepo.findByIdNumber(request.doctorIdNumber);
      if (!doctor) {
        await this.failRequest(request.id, `Doctor with ID ${request.doctorIdNumber} not found`);
        return;
      }

      const patient = await this.patientRepo.findByIdNumber(request.patientIdNumber);
      if (!patient) {
        await this.failRequest(request.id, `Patient with ID ${request.patientIdNumber} not found`);
        return;
      }

      const appointment = Appointment.create({
        id: uuidv4(),
        patientId: patient.id,
        doctorId: doctor.id,
        appointmentDate: request.appointmentDate,
      });

      // Pessimistic lock — unchanged from original CreateAppointmentHandler
      const saved = await this.apptRepo.createWithLock(appointment, this.dataSource);

      // Mark request as COMPLETED
      const completed = request.complete(saved.id);
      await this.requestRepo.update(completed);

      // Publish domain events (fire-and-forget)
      if (this.eventBus) {
        this.eventBus
          .publish(new AppointmentCreatedEvent(saved.id, saved.patientId, saved.doctorId, saved.appointmentDate))
          .catch((err) => this.logger.error('Failed to publish AppointmentCreatedEvent', err?.message));

        this.eventBus
          .publish(new AppointmentRequestProcessedEvent(
            requestId,
            'COMPLETED',
            request.patientIdNumber,
            request.doctorIdNumber,
            request.appointmentDate,
            saved.id,
            null,
          ))
          .catch((err) => this.logger.error('Failed to publish AppointmentRequestProcessedEvent', err?.message));
      }

      this.logger.log(`Appointment request ${requestId} completed → appointment ${saved.id}`);
    } catch (err) {
      const reason = (err as Error).message ?? 'Unknown error';
      this.logger.error(`Appointment request ${requestId} failed: ${reason}`);
      await this.failRequest(requestId, reason);
    }
  }

  private async failRequest(requestId: string, reason: string): Promise<void> {
    const request = await this.requestRepo.findById(requestId);
    if (!request || !request.isPending) return;

    const failed = request.fail(reason);
    await this.requestRepo.update(failed);

    if (this.eventBus) {
      this.eventBus
        .publish(new AppointmentRequestProcessedEvent(
          requestId,
          'FAILED',
          request.patientIdNumber,
          request.doctorIdNumber,
          request.appointmentDate,
          null,
          reason,
        ))
        .catch((err) => this.logger.error('Failed to publish AppointmentRequestProcessedEvent', err?.message));
    }
  }
}
