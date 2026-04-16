export interface IDomainEvent {
  readonly occurredAt: Date;
  readonly eventName: string;
}

export interface IEventBus {
  publish<T extends IDomainEvent>(event: T): Promise<void>;
}

export const EVENT_BUS = Symbol('IEventBus');
