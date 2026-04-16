import { SnsEventBus } from './sns-event-bus.service';
import { IDomainEvent } from '../interfaces/event-bus.interface';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';

// Mock the AWS SDK SNS client
jest.mock('@aws-sdk/client-sns', () => {
  const mockSend = jest.fn();
  const MockSNSClient = jest.fn().mockImplementation(() => ({ send: mockSend }));
  const MockPublishCommand = jest.fn().mockImplementation((input) => ({ input }));
  return { SNSClient: MockSNSClient, PublishCommand: MockPublishCommand, mockSend };
});

const { mockSend } = jest.requireMock('@aws-sdk/client-sns') as {
  mockSend: jest.Mock;
};

class TestEvent implements IDomainEvent {
  readonly occurredAt = new Date('2026-01-01T10:00:00Z');
  readonly eventName = 'test.event';
  constructor(readonly payload: string) {}
}

describe('SnsEventBus', () => {
  const TOPIC_ARN = 'arn:aws:sns:us-east-1:123456789012:hospital-events';
  let bus: SnsEventBus;

  beforeEach(() => {
    jest.clearAllMocks();
    mockSend.mockResolvedValue({ MessageId: 'msg-001' });
    bus = new SnsEventBus(TOPIC_ARN);
  });

  it('publishes to the configured topic ARN', async () => {
    await bus.publish(new TestEvent('data'));

    const [command] = mockSend.mock.calls[0];
    expect(command.input.TopicArn).toBe(TOPIC_ARN);
  });

  it('serializes the event as the Message body', async () => {
    const event = new TestEvent('hello-world');
    await bus.publish(event);

    const [command] = mockSend.mock.calls[0];
    const parsed = JSON.parse(command.input.Message);
    expect(parsed.eventName).toBe('test.event');
    expect(parsed.payload).toBe('hello-world');
  });

  it('sets eventName as a MessageAttribute for SNS filtering', async () => {
    await bus.publish(new TestEvent('data'));

    const [command] = mockSend.mock.calls[0];
    expect(command.input.MessageAttributes).toEqual(
      expect.objectContaining({
        eventName: {
          DataType: 'String',
          StringValue: 'test.event',
        },
      }),
    );
  });

  it('sets Subject to eventName for human-readable log entries', async () => {
    await bus.publish(new TestEvent('data'));

    const [command] = mockSend.mock.calls[0];
    expect(command.input.Subject).toBe('test.event');
  });

  it('calls SNSClient.send exactly once per publish', async () => {
    await bus.publish(new TestEvent('a'));
    await bus.publish(new TestEvent('b'));

    expect(mockSend).toHaveBeenCalledTimes(2);
  });

  it('propagates SNS errors so the caller can handle them', async () => {
    mockSend.mockRejectedValueOnce(new Error('SNS unavailable'));

    await expect(bus.publish(new TestEvent('data'))).rejects.toThrow('SNS unavailable');
  });

  it('creates SNSClient with the correct AWS region from ARN', async () => {
    // ARN format: arn:aws:sns:<region>:<accountId>:<topicName>
    const arnUsWest = 'arn:aws:sns:us-west-2:123456789012:hospital-events';
    const busBusWest = new SnsEventBus(arnUsWest);
    await busBusWest.publish(new TestEvent('data'));

    const MockSNSClient = jest.requireMock('@aws-sdk/client-sns').SNSClient as jest.Mock;
    const lastInstance = MockSNSClient.mock.calls[MockSNSClient.mock.calls.length - 1][0];
    expect(lastInstance.region).toBe('us-west-2');
  });
});
