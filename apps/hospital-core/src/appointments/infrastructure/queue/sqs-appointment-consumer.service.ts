import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { SQSClient, ReceiveMessageCommand, DeleteMessageCommand, Message } from '@aws-sdk/client-sqs';
import { ProcessAppointmentRequestHandler } from '../../application/handlers/process-appointment-request.handler';

/**
 * SQS-based consumer for appointment requests.
 *
 * Polls an SQS queue for appointment request messages. Each message contains { requestId }.
 * The handler loads the full request from DB, validates, applies pessimistic lock,
 * and updates the request status.
 *
 * This consumer runs in the same ECS task as hospital-core in AWS environments.
 * For local dev, use AppointmentRequestConsumer (RabbitMQ-based).
 */
@Injectable()
export class SqsAppointmentConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SqsAppointmentConsumer.name);
  private client: SQSClient;
  private polling = false;

  constructor(
    private readonly queueUrl: string,
    private readonly handler: ProcessAppointmentRequestHandler,
  ) {
    const region = process.env.AWS_REGION ?? 'us-east-1';
    this.client = new SQSClient({ region });
    this.logger.log(`SQS consumer initialized for queue: ${this.queueUrl}`);
  }

  async onModuleInit(): Promise<void> {
    this.polling = true;
    this.poll();  // Start long-polling loop
    this.logger.log(`SQS consumer started polling`);
  }

  async onModuleDestroy(): Promise<void> {
    this.polling = false;
    this.logger.log('SQS consumer stopped');
  }

  /**
   * Continuous polling loop with long polling (20s wait time).
   * Runs indefinitely while polling=true.
   */
  private async poll(): Promise<void> {
    while (this.polling) {
      try {
        const command = new ReceiveMessageCommand({
          QueueUrl: this.queueUrl,
          MaxNumberOfMessages: 1,
          WaitTimeSeconds: 20,  // Long polling - reduces empty responses
          VisibilityTimeout: 300,  // 5 minutes to process
        });

        const response = await this.client.send(command);

        if (response.Messages && response.Messages.length > 0) {
          for (const message of response.Messages) {
            await this.processMessage(message);

            // Delete message after successful processing
            await this.deleteMessage(message);
          }
        }
      } catch (error) {
        this.logger.error('Error polling SQS queue', error);
        // Wait 5 seconds before retrying on error
        await new Promise(resolve => setTimeout(resolve, 5000));
      }
    }
  }

  /**
   * Process a single SQS message.
   * Extracts requestId and delegates to ProcessAppointmentRequestHandler.
   */
  private async processMessage(message: Message): Promise<void> {
    try {
      if (!message.Body) {
        this.logger.warn(`Received message without body: ${message.MessageId}`);
        return;
      }

      const body = JSON.parse(message.Body);
      const { requestId } = body;

      if (!requestId) {
        this.logger.error(`Message missing requestId: ${message.MessageId}`);
        throw new Error('Invalid message format: missing requestId');
      }

      this.logger.debug(`Processing appointment request: ${requestId}`);
      await this.handler.process(requestId);
      this.logger.debug(`Successfully processed request: ${requestId}`);
    } catch (error) {
      this.logger.error(`Failed to process message ${message.MessageId}`, error);
      throw error;  // Will retry via SQS visibility timeout, then DLQ after maxReceiveCount
    }
  }

  /**
   * Delete message from queue after successful processing.
   */
  private async deleteMessage(message: Message): Promise<void> {
    if (!message.ReceiptHandle) {
      this.logger.warn(`Cannot delete message without ReceiptHandle: ${message.MessageId}`);
      return;
    }

    try {
      const command = new DeleteMessageCommand({
        QueueUrl: this.queueUrl,
        ReceiptHandle: message.ReceiptHandle,
      });

      await this.client.send(command);
      this.logger.debug(`Deleted message from queue: ${message.MessageId}`);
    } catch (error) {
      this.logger.error(`Failed to delete message ${message.MessageId}`, error);
      // Non-fatal - message will become visible again after timeout
    }
  }
}
