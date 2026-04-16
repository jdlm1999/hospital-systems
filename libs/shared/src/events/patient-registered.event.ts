import { IDomainEvent } from '../interfaces/event-bus.interface';

export class PatientRegisteredEvent implements IDomainEvent {
  readonly eventName = 'patient.registered';
  readonly occurredAt: Date;

  constructor(
    public readonly patientId: string,
    public readonly idNumber: string,
    public readonly email: string,
  ) {
    this.occurredAt = new Date();
  }
}
