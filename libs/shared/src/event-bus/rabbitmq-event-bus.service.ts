import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as amqplib from 'amqplib';
import { IDomainEvent, IEventBus } from '../interfaces/event-bus.interface';

/**
 * RabbitMQ implementation of IEventBus.
 *
 * Uses a topic exchange `hospital.events`.
 * Routing key = event.eventName (e.g. "appointment.created", "patient.registered").
 *
 * Publishers: hospital-core (CreateAppointmentHandler, CreatePatientHandler)
 * Consumers:  notification-service (binds queues to this exchange)
 */
@Injectable()
export class RabbitMqEventBus implements IEventBus, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMqEventBus.name);
  readonly exchange = 'hospital.events';

  private connection: amqplib.ChannelModel | null = null;
  private channel: amqplib.Channel | null = null;
  private isConnected = false;

  constructor(private readonly url: string) {}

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
      await this.channel.assertExchange(this.exchange, 'topic', { durable: true });
      this.isConnected = true;
      this.logger.log(`Connected to RabbitMQ — exchange: ${this.exchange}`);

      (this.connection as any).on('error', (err: Error) => {
        this.logger.error('RabbitMQ connection error', err.message);
        this.isConnected = false;
      });
      (this.connection as any).on('close', () => {
        this.logger.warn('RabbitMQ connection closed');
        this.isConnected = false;
      });
    } catch (err) {
      this.logger.error('Failed to connect to RabbitMQ', (err as Error).message);
      this.isConnected = false;
      // Non-blocking: service starts even if RabbitMQ is temporarily unavailable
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

  async publish<T extends IDomainEvent>(event: T): Promise<void> {
    if (!this.channel || !this.isConnected) {
      throw new Error('RabbitMQ channel not available');
    }

    const payload = Buffer.from(JSON.stringify(event));
    this.channel.publish(this.exchange, event.eventName, payload, { persistent: true });
    this.logger.debug(`Published event: ${event.eventName}`);
  }
}
