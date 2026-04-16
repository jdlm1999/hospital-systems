import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';

/**
 * Thin wrapper around ioredis exposing typed get/set/del/delByPattern.
 *
 * Designed to be injected into QueryHandlers for read-path caching.
 * Cache keys follow the convention: `<resource>:<qualifier>:<params>`
 *   e.g. "doctors:available:2026-05-01"
 *        "doctors:list:1:10"
 *        "patients:list:1:10"
 *
 * Cache invalidation is done via delByPattern in command handlers.
 */
@Injectable()
export class RedisCacheService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisCacheService.name);
  private client: Redis;

  constructor(private readonly url: string) {}

  onModuleInit(): void {
    this.client = new Redis(this.url, {
      lazyConnect: true,
      // Fail fast on connection issues rather than silently stalling
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
    });

    this.client.on('connect', () => this.logger.log('Connected to Redis cache'));
    this.client.on('error', (err) => this.logger.error('Redis cache error', err.message));
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) await this.client.quit();
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const raw = await this.client.get(key);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch (err) {
      this.logger.error(`Cache GET failed for key "${key}"`, (err as Error).message);
      return null; // Cache miss — fallback to DB
    }
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    try {
      await this.client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch (err) {
      this.logger.error(`Cache SET failed for key "${key}"`, (err as Error).message);
      // Non-blocking: DB result is still returned to the caller
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.client.del(key);
    } catch (err) {
      this.logger.error(`Cache DEL failed for key "${key}"`, (err as Error).message);
    }
  }

  async delByPattern(pattern: string): Promise<void> {
    try {
      const keys = await this.client.keys(pattern);
      if (keys.length > 0) {
        await this.client.del(...keys);
        this.logger.debug(`Cache invalidated ${keys.length} keys matching "${pattern}"`);
      }
    } catch (err) {
      this.logger.error(`Cache DELBYPATT failed for pattern "${pattern}"`, (err as Error).message);
    }
  }
}
