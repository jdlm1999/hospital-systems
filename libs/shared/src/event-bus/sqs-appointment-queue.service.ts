import { Injectable, Logger } from '@nestjs/common';
import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs';
import { IAppointmentRequestQueue } from '../interfaces/appointment-request-queue.interface';

/**
 * AWS SQS implementation of IAppointmentRequestQueue.
 *
 * Sends requestId to an SQS queue. The worker in hospital-core polls the queue (or is triggered via ECS).
 *
 * Production: set APPOINTMENT_QUEUE_PROVIDER=sqs + APPOINTMENT_QUEUE_URL env vars
 */
@Injectable()
export class SqsAppointmentQueue implements IAppointmentRequestQueue {
  private readonly logger = new Logger(SqsAppointmentQueue.name);
  private readonly client: SQSClient;

  constructor(private readonly queueUrl: string) {
    const region = process.env.AWS_REGION ?? 'us-east-1';
    this.client = new SQSClient({ region });
  }

  async enqueue(requestId: string): Promise<void> {
    const command = new SendMessageCommand({
      QueueUrl: this.queueUrl,
      MessageBody: JSON.stringify({ requestId }),
      MessageAttributes: {
        requestId: {
          DataType: 'String',
          StringValue: requestId,
        },
      },
    });

    await this.client.send(command);
    this.logger.debug(`Enqueued appointment request to SQS: ${requestId}`);
  }
}
