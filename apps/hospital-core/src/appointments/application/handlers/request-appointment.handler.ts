import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject, Logger } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { RequestAppointmentCommand } from '../commands/request-appointment.command';
import { IAppointmentRequestRepository, APPOINTMENT_REQUEST_REPOSITORY } from '../../domain/repositories/appointment-request.repository.interface';
import { IAppointmentRequestQueue, APPOINTMENT_REQUEST_QUEUE } from '@app/shared/interfaces/appointment-request-queue.interface';
import { AppointmentRequest } from '../../domain/entities/appointment-request.entity';

@CommandHandler(RequestAppointmentCommand)
export class RequestAppointmentHandler implements ICommandHandler<RequestAppointmentCommand> {
  private readonly logger = new Logger(RequestAppointmentHandler.name);

  constructor(
    @Inject(APPOINTMENT_REQUEST_REPOSITORY) private readonly requestRepo: IAppointmentRequestRepository,
    @Inject(APPOINTMENT_REQUEST_QUEUE) private readonly queue: IAppointmentRequestQueue,
  ) {}

  async execute(command: RequestAppointmentCommand): Promise<AppointmentRequest> {
    const request = AppointmentRequest.create({
      id: uuidv4(),
      patientIdNumber: command.patientIdNumber,
      doctorIdNumber: command.doctorIdNumber,
      appointmentDate: command.appointmentDate,
      requestedBy: command.requestedBy,
      requestedByRole: command.requestedByRole,
    });

    const saved = await this.requestRepo.save(request);

    try {
      await this.queue.enqueue(saved.id);
    } catch (err) {
      this.logger.error(`Failed to enqueue appointment request ${saved.id}`, (err as Error).message);
      // Propagate: if we cannot enqueue, return 503 so the client can retry.
      // The saved PENDING record will be cleaned up by future TTL job or client retry.
      throw err;
    }

    return saved;
  }
}
