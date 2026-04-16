import { Injectable } from '@nestjs/common';
import { IEventConsumer } from './event-consumer.interface';
import { NotificationLogger } from '../services/notification-logger.service';

@Injectable()
export class PatientRegisteredConsumer implements IEventConsumer {
  readonly routingKey = 'patient.registered';

  constructor(private readonly notificationLogger: NotificationLogger) {}

  async handle(payload: Record<string, unknown>): Promise<void> {
    const { patientId, idNumber, email, occurredAt } = payload as {
      patientId: string;
      idNumber: string;
      email: string;
      occurredAt: string;
    };

    // In production: send welcome email, trigger onboarding workflow, etc.
    this.notificationLogger.log({
      type: 'PATIENT_WELCOME',
      channel: 'email',
      recipient: email,
      subject: 'Welcome to the Hospital System',
      body: `Hello, patient ${idNumber}. Your account has been created successfully.`,
      metadata: { patientId, occurredAt },
    });
  }
}
