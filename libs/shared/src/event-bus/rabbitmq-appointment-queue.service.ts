import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as amqplib from 'amqplib';
import { IAppointmentRequestQueue } from '../interfaces/appointment-request-queue.interface';

/**
 * RabbitMQ implementation of IAppointmentRequestQueue.
 *
 * Uses a simple durable queue `appointment.requests`.
 * Each message contains only the requestId — the worker reads the full request from DB.
 *
 * Local dev: used when APPOINTMENT_QUEUE_PROVIDER=rabbitmq (default)
 * Consumer:  AppointmentRequestConsumer in hospital-core
 */
@Injectable()
export class RabbitMqAppointmentQueue implements IAppointmentRequestQueue, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMqAppointmentQueue.name);
  readonly queueName = 'appointment.requests';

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
      await this.channel.assertQueue(this.queueName, { durable: true });
      this.isConnected = true;
      this.logger.log(`Connected to RabbitMQ — queue: ${this.queueName}`);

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

  async enqueue(requestId: string): Promise<void> {
    if (!this.channel || !this.isConnected) {
      throw new Error('RabbitMQ channel not available');
    }
    const payload = Buffer.from(JSON.stringify({ requestId }));
    this.channel.sendToQueue(this.queueName, payload, { persistent: true });
    this.logger.debug(`Enqueued appointment request: ${requestId}`);
  }
}
