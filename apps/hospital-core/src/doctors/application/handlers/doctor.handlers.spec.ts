import { CreateDoctorHandler } from './create-doctor.handler';
import { UpdateDoctorHandler } from './update-doctor.handler';
import { DeleteDoctorHandler } from './delete-doctor.handler';
import { GetDoctorByIdHandler, GetDoctorByIdNumberHandler, ListDoctorsHandler, GetAvailableDoctorsHandler } from './get-doctor.handler';
import { CreateDoctorCommand } from '../commands/create-doctor.command';
import { UpdateDoctorCommand } from '../commands/update-doctor.command';
import { DeleteDoctorCommand } from '../commands/delete-doctor.command';
import { GetDoctorByIdQuery, GetDoctorByIdNumberQuery, ListDoctorsQuery, GetAvailableDoctorsQuery } from '../queries/get-doctor.query';
import { IDoctorRepository } from '../../domain/repositories/doctor.repository.interface';
import { ConflictException } from '@app/shared/exceptions/conflict.exception';
import { NotFoundException } from '@app/shared/exceptions/not-found.exception';
import { Doctor } from '../../domain/entities/doctor.entity';
import { RedisCacheService } from '@app/shared/cache/redis-cache.service';

const buildRepo = (): jest.Mocked<IDoctorRepository> => ({
  findById: jest.fn(),
  findByIdNumber: jest.fn(),
  findAll: jest.fn(),
  findAvailableByDate: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  existsByIdNumber: jest.fn(),
  existsByEmail: jest.fn(),
  existsByLicense: jest.fn(),
});

const makeDoctor = () => Doctor.create({
  id: 'uuid-doc-1',
  idNumber: '99887766',
  firstName: 'Ana',
  lastName: 'García',
  email: 'ana.garcia@hospital.com',
  phone: '3001112233',
  address: 'Av Siempre Viva 123',
  city: 'Bogotá',
  licenseNumber: 'MED-12345',
  hireDate: new Date('2020-01-15'),
});

const makeCommand = () => new CreateDoctorCommand(
  '99887766', 'Ana', 'García', 'ana.garcia@hospital.com',
  '3001112233', 'Av Siempre Viva 123', 'Bogotá', 'MED-12345', new Date('2020-01-15'),
);

describe('CreateDoctorHandler', () => {
  it('should create doctor successfully', async () => {
    const repo = buildRepo();
    repo.existsByIdNumber.mockResolvedValue(false);
    repo.existsByEmail.mockResolvedValue(false);
    repo.existsByLicense.mockResolvedValue(false);
    repo.save.mockImplementation(async (d) => d);
    const handler = new CreateDoctorHandler(repo);
    const result = await handler.execute(makeCommand());
    expect(repo.save).toHaveBeenCalledTimes(1);
    expect(result.licenseNumber).toBe('MED-12345');
  });

  it('should be idempotent — return existing doctor on same idNumber', async () => {
    const repo = buildRepo();
    const existing = makeDoctor();
    repo.existsByIdNumber.mockResolvedValue(true);
    repo.findByIdNumber.mockResolvedValue(existing);
    const handler = new CreateDoctorHandler(repo);
    const result = await handler.execute(makeCommand());
    expect(repo.save).not.toHaveBeenCalled();
    expect(result).toBe(existing);
  });

  it('should throw ConflictException if email already taken', async () => {
    const repo = buildRepo();
    repo.existsByIdNumber.mockResolvedValue(false);
    repo.existsByEmail.mockResolvedValue(true);
    const handler = new CreateDoctorHandler(repo);
    await expect(handler.execute(makeCommand())).rejects.toThrow(ConflictException);
  });

  it('should throw ConflictException if license number already taken', async () => {
    const repo = buildRepo();
    repo.existsByIdNumber.mockResolvedValue(false);
    repo.existsByEmail.mockResolvedValue(false);
    repo.existsByLicense.mockResolvedValue(true);
    const handler = new CreateDoctorHandler(repo);
    await expect(handler.execute(makeCommand())).rejects.toThrow(ConflictException);
  });
});

describe('UpdateDoctorHandler', () => {
  it('should update and return doctor', async () => {
    const repo = buildRepo();
    repo.findById.mockResolvedValue(makeDoctor());
    repo.update.mockImplementation(async (d) => d);
    const handler = new UpdateDoctorHandler(repo);
    const result = await handler.execute(new UpdateDoctorCommand('uuid-doc-1', 'María'));
    expect(result.firstName).toBe('María');
  });

  it('should throw NotFoundException when doctor not found', async () => {
    const repo = buildRepo();
    repo.findById.mockResolvedValue(null);
    const handler = new UpdateDoctorHandler(repo);
    await expect(handler.execute(new UpdateDoctorCommand('ghost'))).rejects.toThrow(NotFoundException);
  });
});

describe('DeleteDoctorHandler', () => {
  it('should delete existing doctor', async () => {
    const repo = buildRepo();
    repo.findById.mockResolvedValue(makeDoctor());
    const handler = new DeleteDoctorHandler(repo);
    await handler.execute(new DeleteDoctorCommand('uuid-doc-1'));
    expect(repo.delete).toHaveBeenCalledWith('uuid-doc-1');
  });

  it('should throw NotFoundException when not found', async () => {
    const repo = buildRepo();
    repo.findById.mockResolvedValue(null);
    const handler = new DeleteDoctorHandler(repo);
    await expect(handler.execute(new DeleteDoctorCommand('ghost'))).rejects.toThrow(NotFoundException);
  });
});

describe('GetDoctorByIdHandler', () => {
  it('should return doctor by id', async () => {
    const repo = buildRepo();
    repo.findById.mockResolvedValue(makeDoctor());
    const handler = new GetDoctorByIdHandler(repo);
    const result = await handler.execute(new GetDoctorByIdQuery('uuid-doc-1'));
    expect(result).toBeDefined();
  });

  it('should throw NotFoundException', async () => {
    const repo = buildRepo();
    repo.findById.mockResolvedValue(null);
    const handler = new GetDoctorByIdHandler(repo);
    await expect(handler.execute(new GetDoctorByIdQuery('ghost'))).rejects.toThrow(NotFoundException);
  });
});

describe('GetDoctorByIdNumberHandler', () => {
  it('should return doctor by id number', async () => {
    const repo = buildRepo();
    repo.findByIdNumber.mockResolvedValue(makeDoctor());
    const handler = new GetDoctorByIdNumberHandler(repo);
    const result = await handler.execute(new GetDoctorByIdNumberQuery('99887766'));
    expect(result).toBeDefined();
  });

  it('should throw NotFoundException', async () => {
    const repo = buildRepo();
    repo.findByIdNumber.mockResolvedValue(null);
    const handler = new GetDoctorByIdNumberHandler(repo);
    await expect(handler.execute(new GetDoctorByIdNumberQuery('000'))).rejects.toThrow(NotFoundException);
  });
});

describe('ListDoctorsHandler', () => {
  it('should return paginated doctors', async () => {
    const repo = buildRepo();
    repo.findAll.mockResolvedValue({ data: [], total: 0, page: 1, limit: 10, totalPages: 0 });
    const handler = new ListDoctorsHandler(repo);
    const result = await handler.execute(new ListDoctorsQuery(1, 10));
    expect(result).toHaveProperty('data');
  });
});

describe('GetAvailableDoctorsHandler', () => {
  it('should return list of available doctors for a date', async () => {
    const repo = buildRepo();
    repo.findAvailableByDate.mockResolvedValue([makeDoctor()]);
    const handler = new GetAvailableDoctorsHandler(repo);
    const result = await handler.execute(new GetAvailableDoctorsQuery(new Date()));
    expect(result).toHaveLength(1);
  });
});

describe('ListDoctorsQuery pagination bounds', () => {
  it('should use default page=1 and limit=10 when constructed with no args', () => {
    const q = new ListDoctorsQuery();
    expect(q.page).toBe(1);
    expect(q.limit).toBe(10);
  });

  it('should cap limit at 100 to prevent database overload', () => {
    const q = new ListDoctorsQuery(1, 999);
    expect(q.limit).toBe(100);
  });

  it('should enforce minimum page of 1', () => {
    const q = new ListDoctorsQuery(0, 5);
    expect(q.page).toBe(1);
  });
});

// ─── Cache-aware handler specs ────────────────────────────────────────────────

const buildMockCache = (): jest.Mocked<RedisCacheService> =>
  ({
    get: jest.fn(),
    set: jest.fn().mockResolvedValue(undefined),
    del: jest.fn().mockResolvedValue(undefined),
    delByPattern: jest.fn().mockResolvedValue(undefined),
  }) as any;

describe('GetAvailableDoctorsHandler — cache integration', () => {
  it('should return cached result without hitting repository', async () => {
    const repo = buildRepo();
    const cache = buildMockCache();
    const cached = [makeDoctor()];
    cache.get.mockResolvedValue(cached);

    const handler = new GetAvailableDoctorsHandler(repo, cache);
    const result = await handler.execute(new GetAvailableDoctorsQuery(new Date('2026-05-01')));

    expect(cache.get).toHaveBeenCalledWith('doctors:available:2026-05-01');
    expect(repo.findAvailableByDate).not.toHaveBeenCalled();
    expect(result).toEqual(cached);
  });

  it('should populate cache with DB result on cache miss', async () => {
    const repo = buildRepo();
    const cache = buildMockCache();
    const doctors = [makeDoctor()];
    cache.get.mockResolvedValue(null);
    repo.findAvailableByDate.mockResolvedValue(doctors);

    const handler = new GetAvailableDoctorsHandler(repo, cache);
    const result = await handler.execute(new GetAvailableDoctorsQuery(new Date('2026-05-01')));

    expect(repo.findAvailableByDate).toHaveBeenCalled();
    expect(cache.set).toHaveBeenCalledWith('doctors:available:2026-05-01', doctors, 60);
    expect(result).toEqual(doctors);
  });

  it('should fallback to DB when cache throws (graceful degradation)', async () => {
    const repo = buildRepo();
    const cache = buildMockCache();
    const doctors = [makeDoctor()];
    cache.get.mockRejectedValue(new Error('Redis unavailable'));
    repo.findAvailableByDate.mockResolvedValue(doctors);

    const handler = new GetAvailableDoctorsHandler(repo, cache);
    const result = await handler.execute(new GetAvailableDoctorsQuery(new Date('2026-05-01')));

    expect(result).toEqual(doctors);
  });
});

describe('ListDoctorsHandler — cache integration', () => {
  it('should serve paginated list from cache when available', async () => {
    const repo = buildRepo();
    const cache = buildMockCache();
    const cachedResult = { data: [makeDoctor()], total: 1, page: 1, limit: 10, totalPages: 1 };
    cache.get.mockResolvedValue(cachedResult);

    const handler = new ListDoctorsHandler(repo, cache);
    const result = await handler.execute(new ListDoctorsQuery(1, 10));

    expect(cache.get).toHaveBeenCalledWith('doctors:list:1:10');
    expect(repo.findAll).not.toHaveBeenCalled();
    expect(result).toEqual(cachedResult);
  });

  it('should populate cache on cache miss and return DB result', async () => {
    const repo = buildRepo();
    const cache = buildMockCache();
    const dbResult = { data: [], total: 0, page: 1, limit: 10, totalPages: 0 };
    cache.get.mockResolvedValue(null);
    repo.findAll.mockResolvedValue(dbResult);

    const handler = new ListDoctorsHandler(repo, cache);
    await handler.execute(new ListDoctorsQuery(1, 10));

    expect(cache.set).toHaveBeenCalledWith('doctors:list:1:10', dbResult, 120);
  });
});

describe('UpdateDoctorHandler — cache invalidation', () => {
  it('should invalidate doctors cache after updating a doctor', async () => {
    const repo = buildRepo();
    const cache = buildMockCache();
    repo.findById.mockResolvedValue(makeDoctor());
    repo.update.mockImplementation(async (d) => d);

    const handler = new UpdateDoctorHandler(repo, cache);
    await handler.execute(new UpdateDoctorCommand('uuid-doc-1', 'NuevoNombre'));

    expect(cache.delByPattern).toHaveBeenCalledWith('doctors:*');
  });
});

describe('DeleteDoctorHandler — cache invalidation', () => {
  it('should invalidate doctors cache after deleting a doctor', async () => {
    const repo = buildRepo();
    const cache = buildMockCache();
    repo.findById.mockResolvedValue(makeDoctor());

    const handler = new DeleteDoctorHandler(repo, cache);
    await handler.execute(new DeleteDoctorCommand('uuid-doc-1'));

    expect(cache.delByPattern).toHaveBeenCalledWith('doctors:*');
  });
});
