import { RedisCacheService } from './redis-cache.service';

describe('RedisCacheService', () => {
  let service: RedisCacheService;
  let mockRedis: jest.Mocked<any>;

  beforeEach(() => {
    mockRedis = {
      get: jest.fn(),
      set: jest.fn(),
      del: jest.fn(),
      keys: jest.fn(),
      quit: jest.fn().mockResolvedValue('OK'),
    };
    service = new RedisCacheService('redis://localhost:6379');
    (service as any).client = mockRedis;
  });

  describe('get', () => {
    it('should return parsed value when key exists in cache', async () => {
      const cached = { id: '1', name: 'Dr. Smith' };
      mockRedis.get.mockResolvedValue(JSON.stringify(cached));

      const result = await service.get<typeof cached>('doctors:available:2026-05-01');

      expect(mockRedis.get).toHaveBeenCalledWith('doctors:available:2026-05-01');
      expect(result).toEqual(cached);
    });

    it('should return null when key does not exist', async () => {
      mockRedis.get.mockResolvedValue(null);

      const result = await service.get('non-existent-key');

      expect(result).toBeNull();
    });

    it('should return null and not throw when Redis errors', async () => {
      mockRedis.get.mockRejectedValue(new Error('Redis connection lost'));

      const result = await service.get('some-key');

      expect(result).toBeNull();
    });
  });

  describe('set', () => {
    it('should serialize value and store with TTL in seconds', async () => {
      mockRedis.set.mockResolvedValue('OK');
      const value = [{ id: '1' }, { id: '2' }];

      await service.set('doctors:list:1:10', value, 60);

      expect(mockRedis.set).toHaveBeenCalledWith(
        'doctors:list:1:10',
        JSON.stringify(value),
        'EX',
        60,
      );
    });

    it('should not throw when Redis set fails', async () => {
      mockRedis.set.mockRejectedValue(new Error('Redis write error'));

      await expect(service.set('key', 'value', 60)).resolves.not.toThrow();
    });
  });

  describe('del', () => {
    it('should delete a single key', async () => {
      mockRedis.del.mockResolvedValue(1);

      await service.del('doctors:available:2026-05-01');

      expect(mockRedis.del).toHaveBeenCalledWith('doctors:available:2026-05-01');
    });
  });

  describe('delByPattern', () => {
    it('should delete all keys matching a pattern', async () => {
      mockRedis.keys.mockResolvedValue([
        'doctors:available:2026-05-01',
        'doctors:available:2026-05-02',
        'doctors:list:1:10',
      ]);
      mockRedis.del.mockResolvedValue(3);

      await service.delByPattern('doctors:*');

      expect(mockRedis.keys).toHaveBeenCalledWith('doctors:*');
      expect(mockRedis.del).toHaveBeenCalledWith(
        'doctors:available:2026-05-01',
        'doctors:available:2026-05-02',
        'doctors:list:1:10',
      );
    });

    it('should not call del when pattern matches no keys', async () => {
      mockRedis.keys.mockResolvedValue([]);

      await service.delByPattern('non:*:matching:pattern');

      expect(mockRedis.del).not.toHaveBeenCalled();
    });

    it('should not throw when Redis pattern delete fails', async () => {
      mockRedis.keys.mockRejectedValue(new Error('Redis error'));

      await expect(service.delByPattern('key:*')).resolves.not.toThrow();
    });
  });
});
