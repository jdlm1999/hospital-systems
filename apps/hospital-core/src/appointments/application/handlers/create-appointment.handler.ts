import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject, Logger, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { CreateAppointmentCommand } from '../commands/create-appointment.command';
import { IAppointmentRepository, APPOINTMENT_REPOSITORY } from '../../domain/repositories/appointment.repository.interface';
import { IDoctorRepository, DOCTOR_REPOSITORY } from '../../../doctors/domain/repositories/doctor.repository.interface';
import { IPatientRepository, PATIENT_REPOSITORY } from '../../../patients/domain/repositories/patient.repository.interface';
import { Appointment } from '../../domain/entities/appointment.entity';
import { NotFoundException } from '@app/shared/exceptions/not-found.exception';
import { IEventBus, EVENT_BUS } from '@app/shared/interfaces/event-bus.interface';
import { AppointmentCreatedEvent } from '@app/shared/events/appointment-created.event';

@CommandHandler(CreateAppointmentCommand)
export class CreateAppointmentHandler implements ICommandHandler<CreateAppointmentCommand> {
  private readonly logger = new Logger(CreateAppointmentHandler.name);

  constructor(
    @Inject(APPOINTMENT_REPOSITORY) private readonly apptRepo: IAppointmentRepository,
    @Inject(DOCTOR_REPOSITORY) private readonly doctorRepo: IDoctorRepository,
    @Inject(PATIENT_REPOSITORY) private readonly patientRepo: IPatientRepository,
    private readonly dataSource: DataSource,
    @Optional() @Inject(EVENT_BUS) private readonly eventBus?: IEventBus,
  ) {}

  async execute(command: CreateAppointmentCommand): Promise<Appointment> {
    const doctor = await this.doctorRepo.findByIdNumber(command.doctorIdNumber);
    if (!doctor) throw new NotFoundException('Doctor', command.doctorIdNumber);

    const patient = await this.patientRepo.findByIdNumber(command.patientIdNumber);
    if (!patient) throw new NotFoundException('Patient', command.patientIdNumber);

    const appointment = Appointment.create({
      id: uuidv4(),
      patientId: patient.id,
      doctorId: doctor.id,
      appointmentDate: command.appointmentDate,
    });

    // Pessimistic lock is applied inside createWithLock
    const saved = await this.apptRepo.createWithLock(appointment, this.dataSource);

    // Fire-and-forget: publish event after successful persistence
    // A RabbitMQ outage must NOT roll back the appointment creation
    if (this.eventBus) {
      this.eventBus
        .publish(new AppointmentCreatedEvent(saved.id, saved.patientId, saved.doctorId, saved.appointmentDate))
        .catch((err) => this.logger.error('Failed to publish AppointmentCreatedEvent', err?.message));
    }

    return saved;
  }
}
