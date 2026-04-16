import { Injectable } from '@nestjs/common';
import { IEventConsumer } from './event-consumer.interface';
import { NotificationLogger } from '../services/notification-logger.service';

@Injectable()
export class AppointmentRequestProcessedConsumer implements IEventConsumer {
  readonly routingKey = 'appointment.request.processed';

  constructor(private readonly notificationLogger: NotificationLogger) {}

  async handle(payload: Record<string, unknown>): Promise<void> {
    const { requestId, status, patientIdNumber, doctorIdNumber, appointmentDate, appointmentId, failureReason, occurredAt } = payload as {
      requestId: string;
      status: 'COMPLETED' | 'FAILED';
      patientIdNumber: string;
      doctorIdNumber: string;
      appointmentDate: string;
      appointmentId: string | null;
      failureReason: string | null;
      occurredAt: string;
    };

    if (status === 'COMPLETED') {
      this.notificationLogger.log({
        type: 'APPOINTMENT_CONFIRMED',
        channel: 'email',
        recipient: patientIdNumber,
        subject: 'Your appointment has been confirmed',
        body: `Your appointment with doctor ${doctorIdNumber} on ${appointmentDate} has been confirmed. Appointment ID: ${appointmentId}.`,
        metadata: { requestId, appointmentId, occurredAt },
      });
    } else {
      this.notificationLogger.log({
        type: 'APPOINTMENT_FAILED',
        channel: 'email',
        recipient: patientIdNumber,
        subject: 'Your appointment request could not be processed',
        body: `We were unable to schedule your appointment with doctor ${doctorIdNumber} on ${appointmentDate}. Reason: ${failureReason}.`,
        metadata: { requestId, failureReason, occurredAt },
      });
    }
  }
}
