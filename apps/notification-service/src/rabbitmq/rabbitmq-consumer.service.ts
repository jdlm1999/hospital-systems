import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import * as amqplib from 'amqplib';
import { IEventConsumer } from '../consumers/event-consumer.interface';

/**
 * Subscribes to the `hospital.events` topic exchange and dispatches
 * incoming messages to the appropriate IEventConsumer based on routing key.
 *
 * Queue per service: `notification.queue` — durable, with dead-letter support.
 */
@Injectable()
export class RabbitMqConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMqConsumerService.name);
  private readonly exchange = 'hospital.events';
  private readonly queue = 'notification.queue';
  private readonly deadLetterExchange = 'hospital.events.dlx';

  private connection: amqplib.ChannelModel | null = null;
  private channel: amqplib.Channel | null = null;

  constructor(
    private readonly url: string,
    private readonly consumers: IEventConsumer[],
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

      // Dead-letter exchange for failed messages
      await this.channel.assertExchange(this.deadLetterExchange, 'fanout', { durable: true });

      // Main exchange
      await this.channel.assertExchange(this.exchange, 'topic', { durable: true });

      // Durable queue with dead-letter routing
      await this.channel.assertQueue(this.queue, {
        durable: true,
        arguments: {
          'x-dead-letter-exchange': this.deadLetterExchange,
          'x-message-ttl': 30000, // Retry window: 30s
        },
      });

      // Bind queue to all routing keys this service handles
      for (const consumer of this.consumers) {
        await this.channel.bindQueue(this.queue, this.exchange, consumer.routingKey);
        this.logger.log(`Bound queue "${this.queue}" → "${consumer.routingKey}"`);
      }

      // Prefetch 1: process one message at a time to prevent overload
      await this.channel.prefetch(1);

      await this.channel.consume(this.queue, async (msg) => {
        if (!msg) return;
        await this.dispatch(msg);
      });

      this.logger.log('Notification service consuming from RabbitMQ');

      (this.connection as any).on('error', (err: Error) => this.logger.error('RabbitMQ error', err.message));
      (this.connection as any).on('close', () => this.logger.warn('RabbitMQ connection closed'));
    } catch (err) {
      this.logger.error('Failed to connect to RabbitMQ', (err as Error).message);
    }
  }

  private async dispatch(msg: amqplib.Message): Promise<void> {
    const routingKey = msg.fields.routingKey;
    const consumer = this.consumers.find((c) => c.routingKey === routingKey);

    if (!consumer) {
      this.logger.warn(`No consumer for routing key: ${routingKey} — nacking`);
      this.channel?.nack(msg, false, false); // Send to DLX
      return;
    }

    try {
      const payload = JSON.parse(msg.content.toString());
      await consumer.handle(payload);
      this.channel?.ack(msg);
    } catch (err) {
      this.logger.error(`Failed to process message [${routingKey}]`, (err as Error).message);
      this.channel?.nack(msg, false, false); // Send to DLX after failure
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
