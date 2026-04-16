import { GetPatientByIdHandler, GetPatientByIdNumberHandler, ListPatientsHandler } from './get-patient.handler';
import { GetPatientByIdQuery, GetPatientByIdNumberQuery, ListPatientsQuery } from '../queries/get-patient.query';
import { IPatientRepository } from '../../domain/repositories/patient.repository.interface';
import { NotFoundException } from '@app/shared/exceptions/not-found.exception';

const buildRepo = (): jest.Mocked<IPatientRepository> => ({
  findById: jest.fn(),
  findByIdNumber: jest.fn(),
  findAll: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  existsByIdNumber: jest.fn(),
  existsByEmail: jest.fn(),
});

describe('GetPatientByIdHandler', () => {
  it('should return patient when found', async () => {
    const repo = buildRepo();
    repo.findById.mockResolvedValue({ id: 'uuid-1' } as any);
    const handler = new GetPatientByIdHandler(repo);
    const result = await handler.execute(new GetPatientByIdQuery('uuid-1'));
    expect(result).toMatchObject({ id: 'uuid-1' });
  });

  it('should throw NotFoundException when not found', async () => {
    const repo = buildRepo();
    repo.findById.mockResolvedValue(null);
    const handler = new GetPatientByIdHandler(repo);
    await expect(handler.execute(new GetPatientByIdQuery('ghost'))).rejects.toThrow(NotFoundException);
  });
});

describe('GetPatientByIdNumberHandler', () => {
  it('should return patient by id number', async () => {
    const repo = buildRepo();
    repo.findByIdNumber.mockResolvedValue({ idNumber: '123' } as any);
    const handler = new GetPatientByIdNumberHandler(repo);
    const result = await handler.execute(new GetPatientByIdNumberQuery('123'));
    expect(result).toBeDefined();
  });

  it('should throw NotFoundException when not found', async () => {
    const repo = buildRepo();
    repo.findByIdNumber.mockResolvedValue(null);
    const handler = new GetPatientByIdNumberHandler(repo);
    await expect(handler.execute(new GetPatientByIdNumberQuery('000'))).rejects.toThrow(NotFoundException);
  });
});

describe('ListPatientsHandler', () => {
  it('should return paginated patients', async () => {
    const repo = buildRepo();
    repo.findAll.mockResolvedValue({ data: [], total: 0, page: 1, limit: 10, totalPages: 0 });
    const handler = new ListPatientsHandler(repo);
    const result = await handler.execute(new ListPatientsQuery(1, 10));
    expect(result).toHaveProperty('data');
    expect(result).toHaveProperty('total');
  });
});
