import { IDomainEvent } from '../interfaces/event-bus.interface';

export class AppointmentRequestProcessedEvent implements IDomainEvent {
  readonly eventName = 'appointment.request.processed';
  readonly occurredAt: Date;

  constructor(
    public readonly requestId: string,
    public readonly status: 'COMPLETED' | 'FAILED',
    public readonly patientIdNumber: string,
    public readonly doctorIdNumber: string,
    public readonly appointmentDate: Date,
    public readonly appointmentId: string | null,
    public readonly failureReason: string | null,
  ) {
    this.occurredAt = new Date();
  }
}
