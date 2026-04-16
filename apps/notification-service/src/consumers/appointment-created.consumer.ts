import { Injectable } from '@nestjs/common';
import { IEventConsumer } from './event-consumer.interface';
import { NotificationLogger } from '../services/notification-logger.service';

@Injectable()
export class AppointmentCreatedConsumer implements IEventConsumer {
  readonly routingKey = 'appointment.created';

  constructor(private readonly notificationLogger: NotificationLogger) {}

  async handle(payload: Record<string, unknown>): Promise<void> {
    const { appointmentId, patientId, doctorId, appointmentDate, occurredAt } = payload as {
      appointmentId: string;
      patientId: string;
      doctorId: string;
      appointmentDate: string;
      occurredAt: string;
    };

    // In production: send email/SMS via SES, Twilio, etc.
    // Here we log a structured notification record.
    this.notificationLogger.log({
      type: 'APPOINTMENT_CONFIRMATION',
      channel: 'email',
      recipient: patientId,
      subject: 'Your appointment has been scheduled',
      body: `Your appointment with doctor ${doctorId} is scheduled for ${appointmentDate}.`,
      metadata: { appointmentId, doctorId, occurredAt },
    });
  }
}
