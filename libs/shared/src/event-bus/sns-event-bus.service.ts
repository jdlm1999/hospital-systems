import { Injectable, Logger } from '@nestjs/common';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';
import { IDomainEvent, IEventBus } from '../interfaces/event-bus.interface';

/**
 * AWS SNS implementation of IEventBus.
 *
 * Publishes domain events to a SNS topic.
 * The eventName is included as a MessageAttribute for downstream SQS filter policies.
 *
 * Publishers:  hospital-core (CreateAppointmentHandler, CreatePatientHandler)
 * Consumers:   notification Lambda (triggered by SQS subscription on the topic)
 *
 * Local dev:   Use RabbitMqEventBus instead (set EVENT_BUS_PROVIDER=rabbitmq in .env)
 * Production:  Set EVENT_BUS_PROVIDER=sns + SNS_TOPIC_ARN env vars
 */
@Injectable()
export class SnsEventBus implements IEventBus {
  private readonly logger = new Logger(SnsEventBus.name);
  private readonly client: SNSClient;

  constructor(private readonly topicArn: string) {
    // Extract region from ARN: arn:aws:sns:<region>:<account>:<name>
    const region = topicArn.split(':')[3] ?? process.env.AWS_REGION ?? 'us-east-1';
    this.client = new SNSClient({ region });
  }

  async publish<T extends IDomainEvent>(event: T): Promise<void> {
    const command = new PublishCommand({
      TopicArn: this.topicArn,
      Message: JSON.stringify(event),
      Subject: event.eventName,
      MessageAttributes: {
        eventName: {
          DataType: 'String',
          StringValue: event.eventName,
        },
      },
    });

    await this.client.send(command);
    this.logger.debug(`Published event: ${event.eventName}`);
  }
}
