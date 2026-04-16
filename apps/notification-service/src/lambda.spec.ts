import type { SQSEvent, SQSRecord } from 'aws-lambda';

// Must mock NotificationLogger before importing handler
const mockLog = jest.fn();
jest.mock('./services/notification-logger.service', () => ({
  NotificationLogger: jest.fn().mockImplementation(() => ({ log: mockLog })),
}));

import { handler } from './lambda';

/** Builds a minimal SQS record wrapping an SNS notification message. */
function buildSqsRecord(eventName: string, payload: Record<string, unknown>): SQSRecord {
  const snsMessage = {
    Type: 'Notification',
    Subject: eventName,
    Message: JSON.stringify({ eventName, ...payload, occurredAt: new Date().toISOString() }),
    MessageAttributes: {
      eventName: { Type: 'String', Value: eventName },
    },
  };

  return {
    messageId: 'msg-001',
    receiptHandle: 'receipt-001',
    body: JSON.stringify(snsMessage),
    attributes: {} as any,
    messageAttributes: {},
    md5OfBody: '',
    eventSource: 'aws:sqs',
    eventSourceARN: 'arn:aws:sqs:us-east-1:123456789012:notification-queue',
    awsRegion: 'us-east-1',
  };
}

function buildEvent(records: SQSRecord[]): SQSEvent {
  return { Records: records };
}

describe('notification Lambda handler', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('appointment.created', () => {
    it('calls NotificationLogger with APPOINTMENT_CONFIRMATION type', async () => {
      const record = buildSqsRecord('appointment.created', {
        appointmentId: 'appt-1',
        patientId: 'patient-1',
        doctorId: 'doctor-1',
        appointmentDate: '2026-05-01T10:00:00Z',
      });

      await handler(buildEvent([record]));

      expect(mockLog).toHaveBeenCalledTimes(1);
      expect(mockLog).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'APPOINTMENT_CONFIRMATION' }),
      );
    });

    it('includes appointmentDate in the notification body', async () => {
      const record = buildSqsRecord('appointment.created', {
        appointmentId: 'appt-2',
        patientId: 'patient-2',
        doctorId: 'doctor-2',
        appointmentDate: '2026-06-15T09:00:00Z',
      });

      await handler(buildEvent([record]));

      const call = mockLog.mock.calls[0][0];
      expect(call.body).toContain('2026-06-15T09:00:00Z');
    });
  });

  describe('patient.registered', () => {
    it('calls NotificationLogger with PATIENT_WELCOME type', async () => {
      const record = buildSqsRecord('patient.registered', {
        patientId: 'patient-3',
        idNumber: '123456',
        email: 'patient@test.com',
      });

      await handler(buildEvent([record]));

      expect(mockLog).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'PATIENT_WELCOME' }),
      );
    });

    it('sends notification to the patient email', async () => {
      const record = buildSqsRecord('patient.registered', {
        patientId: 'patient-4',
        idNumber: '654321',
        email: 'john@example.com',
      });

      await handler(buildEvent([record]));

      expect(mockLog).toHaveBeenCalledWith(
        expect.objectContaining({ recipient: 'john@example.com' }),
      );
    });
  });

  describe('appointment.request.processed', () => {
    it('calls NotificationLogger with APPOINTMENT_CONFIRMED when status is COMPLETED', async () => {
      const record = buildSqsRecord('appointment.request.processed', {
        requestId: 'req-uuid-1',
        status: 'COMPLETED',
        patientIdNumber: '12345678',
        doctorIdNumber: '99887766',
        appointmentDate: '2026-05-01T10:00:00Z',
        appointmentId: 'appt-uuid-1',
        failureReason: null,
      });

      await handler(buildEvent([record]));

      expect(mockLog).toHaveBeenCalledTimes(1);
      expect(mockLog).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'APPOINTMENT_CONFIRMED' }),
      );
    });

    it('calls NotificationLogger with APPOINTMENT_FAILED when status is FAILED', async () => {
      const record = buildSqsRecord('appointment.request.processed', {
        requestId: 'req-uuid-2',
        status: 'FAILED',
        patientIdNumber: '12345678',
        doctorIdNumber: '99887766',
        appointmentDate: '2026-05-01T10:00:00Z',
        appointmentId: null,
        failureReason: 'Doctor not found',
      });

      await handler(buildEvent([record]));

      expect(mockLog).toHaveBeenCalledTimes(1);
      expect(mockLog).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'APPOINTMENT_FAILED' }),
      );
    });

    it('includes requestId and failureReason in APPOINTMENT_FAILED notification', async () => {
      const record = buildSqsRecord('appointment.request.processed', {
        requestId: 'req-uuid-3',
        status: 'FAILED',
        patientIdNumber: '11111111',
        doctorIdNumber: '22222222',
        appointmentDate: '2026-07-10T14:00:00Z',
        appointmentId: null,
        failureReason: 'Conflict: doctor already booked',
      });

      await handler(buildEvent([record]));

      const call = mockLog.mock.calls[0][0];
      expect(call.body).toContain('Conflict: doctor already booked');
    });
  });

  describe('unknown event', () => {
    it('logs a warning and does not throw for unrecognized eventName', async () => {
      const record = buildSqsRecord('unknown.event', { someField: 'value' });

      // Should not throw — prevents message from going to DLQ for unrecognized events
      await expect(handler(buildEvent([record]))).resolves.toBeUndefined();
      expect(mockLog).not.toHaveBeenCalled();
    });
  });

  describe('multiple records', () => {
    it('processes all records in the batch', async () => {
      const records = [
        buildSqsRecord('appointment.created', {
          appointmentId: 'a1', patientId: 'p1', doctorId: 'd1', appointmentDate: '2026-05-01',
        }),
        buildSqsRecord('patient.registered', {
          patientId: 'p2', idNumber: '111', email: 'a@b.com',
        }),
      ];

      await handler(buildEvent(records));

      expect(mockLog).toHaveBeenCalledTimes(2);
    });
  });

  describe('malformed record', () => {
    it('throws on invalid JSON body so SQS retries and sends to DLQ after max attempts', async () => {
      const badRecord: SQSRecord = {
        ...buildSqsRecord('appointment.created', {}),
        body: 'not-valid-json',
      };

      await expect(handler(buildEvent([badRecord]))).rejects.toThrow();
    });
  });
});
