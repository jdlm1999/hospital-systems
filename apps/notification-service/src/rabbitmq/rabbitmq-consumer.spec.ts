import { RabbitMqConsumerService } from './rabbitmq-consumer.service';
import { IEventConsumer } from '../consumers/event-consumer.interface';

const buildMockConsumer = (routingKey: string): jest.Mocked<IEventConsumer> => ({
  routingKey,
  handle: jest.fn().mockResolvedValue(undefined),
});

const buildMockChannel = () => ({
  assertExchange: jest.fn().mockResolvedValue(undefined),
  assertQueue: jest.fn().mockResolvedValue({ queue: 'notification.queue' }),
  bindQueue: jest.fn().mockResolvedValue(undefined),
  prefetch: jest.fn().mockResolvedValue(undefined),
  consume: jest.fn().mockResolvedValue(undefined),
  ack: jest.fn(),
  nack: jest.fn(),
  close: jest.fn().mockResolvedValue(undefined),
});

const buildMockConnection = (channel: ReturnType<typeof buildMockChannel>) => ({
  createChannel: jest.fn().mockResolvedValue(channel),
  on: jest.fn(),
  close: jest.fn().mockResolvedValue(undefined),
});

describe('RabbitMqConsumerService — dispatch', () => {
  let service: RabbitMqConsumerService;
  let mockChannel: ReturnType<typeof buildMockChannel>;
  let apptConsumer: jest.Mocked<IEventConsumer>;
  let patientConsumer: jest.Mocked<IEventConsumer>;

  beforeEach(() => {
    apptConsumer = buildMockConsumer('appointment.created');
    patientConsumer = buildMockConsumer('patient.registered');
    mockChannel = buildMockChannel();
    const mockConnection = buildMockConnection(mockChannel);

    service = new RabbitMqConsumerService('amqp://localhost', [apptConsumer, patientConsumer]);
    (service as any).channel = mockChannel;
    (service as any).consumers = [apptConsumer, patientConsumer];
  });

  it('should dispatch message to the correct consumer by routing key', async () => {
    const payload = { appointmentId: 'appt-1', patientId: 'p-1', doctorId: 'd-1' };
    const msg = {
      fields: { routingKey: 'appointment.created' },
      content: Buffer.from(JSON.stringify(payload)),
    } as any;

    await (service as any).dispatch(msg);

    expect(apptConsumer.handle).toHaveBeenCalledWith(payload);
    expect(mockChannel.ack).toHaveBeenCalledWith(msg);
    expect(patientConsumer.handle).not.toHaveBeenCalled();
  });

  it('should nack message when no consumer matches routing key', async () => {
    const msg = {
      fields: { routingKey: 'unknown.event' },
      content: Buffer.from('{}'),
    } as any;

    await (service as any).dispatch(msg);

    expect(mockChannel.nack).toHaveBeenCalledWith(msg, false, false);
    expect(apptConsumer.handle).not.toHaveBeenCalled();
  });

  it('should nack message when consumer handle throws an error (sends to DLX)', async () => {
    apptConsumer.handle.mockRejectedValue(new Error('Processing failed'));
    const msg = {
      fields: { routingKey: 'appointment.created' },
      content: Buffer.from(JSON.stringify({ appointmentId: 'appt-1' })),
    } as any;

    await (service as any).dispatch(msg);

    expect(mockChannel.nack).toHaveBeenCalledWith(msg, false, false);
    expect(mockChannel.ack).not.toHaveBeenCalled();
  });

  it('should ack message after successful processing', async () => {
    const msg = {
      fields: { routingKey: 'patient.registered' },
      content: Buffer.from(JSON.stringify({ patientId: 'p-1', email: 'p@test.com' })),
    } as any;

    await (service as any).dispatch(msg);

    expect(patientConsumer.handle).toHaveBeenCalled();
    expect(mockChannel.ack).toHaveBeenCalledWith(msg);
  });
});
