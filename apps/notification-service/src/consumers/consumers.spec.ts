import { AppointmentCreatedConsumer } from './appointment-created.consumer';
import { PatientRegisteredConsumer } from './patient-registered.consumer';
import { AppointmentRequestProcessedConsumer } from './appointment-request-processed.consumer';
import { NotificationLogger } from '../services/notification-logger.service';

describe('AppointmentCreatedConsumer', () => {
  let consumer: AppointmentCreatedConsumer;
  let logger: jest.Mocked<NotificationLogger>;

  beforeEach(() => {
    logger = { log: jest.fn() } as any;
    consumer = new AppointmentCreatedConsumer(logger);
  });

  it('should have routing key "appointment.created"', () => {
    expect(consumer.routingKey).toBe('appointment.created');
  });

  it('should log a structured APPOINTMENT_CONFIRMATION notification', async () => {
    const payload = {
      appointmentId: 'appt-uuid-1',
      patientId: 'patient-uuid-1',
      doctorId: 'doctor-uuid-1',
      appointmentDate: '2026-05-01T10:00:00.000Z',
      occurredAt: '2026-04-13T12:00:00.000Z',
      eventName: 'appointment.created',
    };

    await consumer.handle(payload);

    expect(logger.log).toHaveBeenCalledTimes(1);
    const record = logger.log.mock.calls[0][0];
    expect(record.type).toBe('APPOINTMENT_CONFIRMATION');
    expect(record.channel).toBe('email');
    expect(record.recipient).toBe('patient-uuid-1');
    expect(record.metadata).toMatchObject({ appointmentId: 'appt-uuid-1' });
  });
});

describe('PatientRegisteredConsumer', () => {
  let consumer: PatientRegisteredConsumer;
  let logger: jest.Mocked<NotificationLogger>;

  beforeEach(() => {
    logger = { log: jest.fn() } as any;
    consumer = new PatientRegisteredConsumer(logger);
  });

  it('should have routing key "patient.registered"', () => {
    expect(consumer.routingKey).toBe('patient.registered');
  });

  it('should log a structured PATIENT_WELCOME notification with recipient as email', async () => {
    const payload = {
      patientId: 'patient-uuid-1',
      idNumber: '1234567890',
      email: 'patient@test.com',
      occurredAt: '2026-04-13T12:00:00.000Z',
      eventName: 'patient.registered',
    };

    await consumer.handle(payload);

    expect(logger.log).toHaveBeenCalledTimes(1);
    const record = logger.log.mock.calls[0][0];
    expect(record.type).toBe('PATIENT_WELCOME');
    expect(record.channel).toBe('email');
    expect(record.recipient).toBe('patient@test.com');
    expect(record.metadata).toMatchObject({ patientId: 'patient-uuid-1' });
  });
});

describe('AppointmentRequestProcessedConsumer', () => {
  let consumer: AppointmentRequestProcessedConsumer;
  let logger: jest.Mocked<NotificationLogger>;

  beforeEach(() => {
    logger = { log: jest.fn() } as any;
    consumer = new AppointmentRequestProcessedConsumer(logger);
  });

  it('should have routing key "appointment.request.processed"', () => {
    expect(consumer.routingKey).toBe('appointment.request.processed');
  });

  it('should log APPOINTMENT_CONFIRMED notification when status is COMPLETED', async () => {
    const payload = {
      requestId: 'req-uuid-1',
      status: 'COMPLETED',
      patientIdNumber: '12345678',
      doctorIdNumber: '99887766',
      appointmentDate: '2026-05-01T10:00:00.000Z',
      appointmentId: 'appt-uuid-1',
      failureReason: null,
      occurredAt: new Date().toISOString(),
      eventName: 'appointment.request.processed',
    };

    await consumer.handle(payload);

    expect(logger.log).toHaveBeenCalledTimes(1);
    const record = logger.log.mock.calls[0][0];
    expect(record.type).toBe('APPOINTMENT_CONFIRMED');
    expect(record.channel).toBe('email');
    expect(record.recipient).toBe('12345678');
    expect(record.metadata).toMatchObject({ requestId: 'req-uuid-1', appointmentId: 'appt-uuid-1' });
  });

  it('should log APPOINTMENT_FAILED notification when status is FAILED', async () => {
    const payload = {
      requestId: 'req-uuid-2',
      status: 'FAILED',
      patientIdNumber: '12345678',
      doctorIdNumber: '99887766',
      appointmentDate: '2026-05-01T10:00:00.000Z',
      appointmentId: null,
      failureReason: 'Doctor not found',
      occurredAt: new Date().toISOString(),
      eventName: 'appointment.request.processed',
    };

    await consumer.handle(payload);

    expect(logger.log).toHaveBeenCalledTimes(1);
    const record = logger.log.mock.calls[0][0];
    expect(record.type).toBe('APPOINTMENT_FAILED');
    expect(record.channel).toBe('email');
    expect(record.recipient).toBe('12345678');
    expect(record.metadata).toMatchObject({ requestId: 'req-uuid-2', failureReason: 'Doctor not found' });
  });
});
