import { RabbitMqEventBus } from './rabbitmq-event-bus.service';
import { AppointmentCreatedEvent } from '../events/appointment-created.event';
import { PatientRegisteredEvent } from '../events/patient-registered.event';

describe('RabbitMqEventBus', () => {
  let eventBus: RabbitMqEventBus;
  let mockChannel: jest.Mocked<any>;
  let mockConnection: jest.Mocked<any>;

  beforeEach(() => {
    mockChannel = {
      assertExchange: jest.fn().mockResolvedValue(undefined),
      publish: jest.fn().mockReturnValue(true),
      close: jest.fn().mockResolvedValue(undefined),
    };
    mockConnection = {
      createChannel: jest.fn().mockResolvedValue(mockChannel),
      close: jest.fn().mockResolvedValue(undefined),
    };
    eventBus = new RabbitMqEventBus('amqp://localhost');
    // Inject the mock connection
    (eventBus as any).connection = mockConnection;
    (eventBus as any).channel = mockChannel;
    (eventBus as any).isConnected = true;
  });

  describe('publish', () => {
    it('should publish AppointmentCreatedEvent to the exchange with correct routing key', async () => {
      const event = new AppointmentCreatedEvent(
        'appt-uuid-1',
        'patient-uuid-1',
        'doctor-uuid-1',
        new Date('2026-05-01T10:00:00Z'),
      );

      await eventBus.publish(event);

      expect(mockChannel.publish).toHaveBeenCalledWith(
        'hospital.events',
        'appointment.created',
        expect.any(Buffer),
        { persistent: true },
      );

      const callArgs = mockChannel.publish.mock.calls[0];
      const payload = JSON.parse(callArgs[2].toString());
      expect(payload.appointmentId).toBe('appt-uuid-1');
      expect(payload.patientId).toBe('patient-uuid-1');
      expect(payload.doctorId).toBe('doctor-uuid-1');
      expect(payload.eventName).toBe('appointment.created');
    });

    it('should publish PatientRegisteredEvent to the exchange with correct routing key', async () => {
      const event = new PatientRegisteredEvent('patient-uuid-1', '1234567890', 'patient@test.com');

      await eventBus.publish(event);

      expect(mockChannel.publish).toHaveBeenCalledWith(
        'hospital.events',
        'patient.registered',
        expect.any(Buffer),
        { persistent: true },
      );

      const callArgs = mockChannel.publish.mock.calls[0];
      const payload = JSON.parse(callArgs[2].toString());
      expect(payload.patientId).toBe('patient-uuid-1');
      expect(payload.email).toBe('patient@test.com');
    });

    it('should include occurredAt timestamp in the published payload', async () => {
      const event = new AppointmentCreatedEvent('appt-1', 'p-1', 'd-1', new Date());

      await eventBus.publish(event);

      const callArgs = mockChannel.publish.mock.calls[0];
      const payload = JSON.parse(callArgs[2].toString());
      expect(payload.occurredAt).toBeDefined();
    });

    it('should not throw if channel publish returns false (backpressure)', async () => {
      mockChannel.publish.mockReturnValue(false);
      const event = new AppointmentCreatedEvent('appt-1', 'p-1', 'd-1', new Date());

      await expect(eventBus.publish(event)).resolves.not.toThrow();
    });

    it('should throw and log error if channel is not available', async () => {
      (eventBus as any).channel = null;
      (eventBus as any).isConnected = false;

      const event = new AppointmentCreatedEvent('appt-1', 'p-1', 'd-1', new Date());
      await expect(eventBus.publish(event)).rejects.toThrow('RabbitMQ channel not available');
    });
  });

  describe('exchange configuration', () => {
    it('should use topic exchange named hospital.events', () => {
      expect((eventBus as any).exchange).toBe('hospital.events');
    });
  });
});
