import { IDomainEvent } from '../interfaces/event-bus.interface';

export class AppointmentCreatedEvent implements IDomainEvent {
  readonly eventName = 'appointment.created';
  readonly occurredAt: Date;

  constructor(
    public readonly appointmentId: string,
    public readonly patientId: string,
    public readonly doctorId: string,
    public readonly appointmentDate: Date,
  ) {
    this.occurredAt = new Date();
  }
}
