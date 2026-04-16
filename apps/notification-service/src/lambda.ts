import type { SQSEvent } from 'aws-lambda';
import { Logger } from '@nestjs/common';
import {
  NotificationLogger,
  NotificationRecord,
} from './services/notification-logger.service';

/**
 * AWS Lambda handler triggered by SQS events.
 *
 * Each SQS record body is an SNS notification envelope (raw message delivery = false).
 * Structure:
 *   { Type: 'Notification', Subject: '<eventName>', Message: '<json payload>', ... }
 *
 * The handler parses the SNS envelope, extracts the eventName from Subject,
 * and dispatches to the appropriate notification logic.
 *
 * This replaces notification-service ECS task for the AWS deployment.
 * Local dev continues to use RabbitMqConsumerService + NestJS worker.
 */

const logger = new Logger('NotificationLambda');
const notificationLogger = new NotificationLogger();

interface SnsEnvelope {
  Type: string;
  Subject: string;
  Message: string;
  MessageAttributes?: Record<string, { Type: string; Value: string }>;
}

interface AppointmentCreatedPayload {
  appointmentId: string;
  patientId: string;
  doctorId: string;
  appointmentDate: string;
  occurredAt: string;
}

interface PatientRegisteredPayload {
  patientId: string;
  idNumber: string;
  email: string;
  occurredAt: string;
}

interface AppointmentRequestProcessedPayload {
  requestId: string;
  status: 'COMPLETED' | 'FAILED';
  patientIdNumber: string;
  doctorIdNumber: string;
  appointmentDate: string;
  appointmentId: string | null;
  failureReason: string | null;
  occurredAt: string;
}

function handleAppointmentCreated(payload: AppointmentCreatedPayload): void {
  const record: NotificationRecord = {
    type: 'APPOINTMENT_CONFIRMATION',
    channel: 'email',
    recipient: payload.patientId,
    subject: 'Your appointment has been scheduled',
    body: `Your appointment with doctor ${payload.doctorId} is scheduled for ${payload.appointmentDate}.`,
    metadata: {
      appointmentId: payload.appointmentId,
      doctorId: payload.doctorId,
      occurredAt: payload.occurredAt,
    },
  };
  notificationLogger.log(record);
}

function handlePatientRegistered(payload: PatientRegisteredPayload): void {
  const record: NotificationRecord = {
    type: 'PATIENT_WELCOME',
    channel: 'email',
    recipient: payload.email,
    subject: 'Welcome to the Hospital System',
    body: `Hello, patient ${payload.idNumber}. Your account has been created successfully.`,
    metadata: { patientId: payload.patientId, occurredAt: payload.occurredAt },
  };
  notificationLogger.log(record);
}

function handleAppointmentRequestProcessed(payload: AppointmentRequestProcessedPayload): void {
  if (payload.status === 'COMPLETED') {
    const record: NotificationRecord = {
      type: 'APPOINTMENT_CONFIRMED',
      channel: 'email',
      recipient: payload.patientIdNumber,
      subject: 'Your appointment has been confirmed',
      body: `Your appointment with doctor ${payload.doctorIdNumber} on ${payload.appointmentDate} has been confirmed. Appointment ID: ${payload.appointmentId}.`,
      metadata: { requestId: payload.requestId, appointmentId: payload.appointmentId, occurredAt: payload.occurredAt },
    };
    notificationLogger.log(record);
  } else {
    const record: NotificationRecord = {
      type: 'APPOINTMENT_FAILED',
      channel: 'email',
      recipient: payload.patientIdNumber,
      subject: 'Your appointment request could not be processed',
      body: `We were unable to schedule your appointment with doctor ${payload.doctorIdNumber} on ${payload.appointmentDate}. Reason: ${payload.failureReason}.`,
      metadata: { requestId: payload.requestId, failureReason: payload.failureReason, occurredAt: payload.occurredAt },
    };
    notificationLogger.log(record);
  }
}

export const handler = async (event: SQSEvent): Promise<void> => {
  for (const record of event.Records) {
    // Will throw on invalid JSON — SQS will retry and eventually send to DLQ.
    const envelope: SnsEnvelope = JSON.parse(record.body);
    const eventName: string = envelope.Subject;
    const payload = JSON.parse(envelope.Message);

    switch (eventName) {
      case 'appointment.created':
        handleAppointmentCreated(payload as AppointmentCreatedPayload);
        break;

      case 'patient.registered':
        handlePatientRegistered(payload as PatientRegisteredPayload);
        break;

      case 'appointment.request.processed':
        handleAppointmentRequestProcessed(payload as AppointmentRequestProcessedPayload);
        break;

      default:
        // Unknown event — log and skip. Don't throw (no DLQ needed for unknown events).
        logger.warn(`No handler for event: ${eventName}`);
        break;
    }
  }
};
