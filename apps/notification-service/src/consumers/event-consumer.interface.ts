export interface IEventConsumer {
  /**
   * The RabbitMQ routing key this consumer handles.
   * Matches the IDomainEvent.eventName published by hospital-core.
   */
  readonly routingKey: string;

  /**
   * Process a decoded event payload.
   */
  handle(payload: Record<string, unknown>): Promise<void>;
}
