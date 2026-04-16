import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import * as amqplib from 'amqplib';
import { ProcessAppointmentRequestHandler } from '../../application/handlers/process-appointment-request.handler';

/**
 * Consumes messages from the `appointment.requests` queue.
 *
 * Each message contains { requestId }. The handler loads the full request from DB,
 * runs validation + pessimistic lock, and updates the request status.
 *
 * Local dev: RabbitMQ (default)
 * AWS:       This service still runs in ECS; SQS polling is handled by the same logic
 *            but the queue implementation switches to SqsAppointmentQueue via env var.
 */
@Injectable()
export class AppointmentRequestConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AppointmentRequestConsumer.name);
  readonly queueName = 'appointment.requests';
  readonly deadLetterExchange = 'appointment.requests.dlx';

  private connection: amqplib.ChannelModel | null = null;
  private channel: amqplib.Channel | null = null;

  constructor(
    private readonly url: string,
    private readonly handler: ProcessAppointmentRequestHandler,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.disconnect();
  }

  private async connect(): Promise<void> {
    try {
      this.connection = await amqplib.connect(this.url);
      this.channel = await this.connection.createChannel();

      // Dead-letter exchange for messages that fail after max retries
      await this.channel.assertExchange(this.deadLetterExchange, 'fanout', { durable: true });

      // Durable queue with dead-letter and message TTL for retry window
      await this.channel.assertQueue(this.queueName, {
        durable: true,
        arguments: {
          'x-dead-letter-exchange': this.deadLetterExchange,
          'x-message-ttl': 60000, // 60s retry window
        },
      });

      // Process one message at a time to respect pessimistic lock sequencing
      await this.channel.prefetch(1);

      await this.channel.consume(this.queueName, async (msg) => {
        if (!msg) return;
        await this.dispatch(msg);
      });

      this.logger.log(`Consuming appointment requests from queue: ${this.queueName}`);

      (this.connection as any).on('error', (err: Error) => this.logger.error('RabbitMQ error', err.message));
      (this.connection as any).on('close', () => this.logger.warn('RabbitMQ connection closed'));
    } catch (err) {
      this.logger.error('Failed to connect to RabbitMQ appointment queue', (err as Error).message);
    }
  }

  private async dispatch(msg: amqplib.Message): Promise<void> {
    let requestId: string | undefined;
    try {
      const body = JSON.parse(msg.content.toString()) as { requestId: string };
      requestId = body.requestId;

      await this.handler.process(requestId);
      this.channel?.ack(msg);
    } catch (err) {
      this.logger.error(`Failed to process appointment request ${requestId ?? 'unknown'}`, (err as Error).message);
      // nack without requeue → goes to DLX for dead-letter handling
      this.channel?.nack(msg, false, false);
    }
  }

  private async disconnect(): Promise<void> {
    try {
      if (this.channel) await this.channel.close();
      if (this.connection) await this.connection.close();
    } catch {
      // Ignore errors on shutdown
    }
  }
}
