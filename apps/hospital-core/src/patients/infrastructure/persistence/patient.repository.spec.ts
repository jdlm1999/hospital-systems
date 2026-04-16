import { PatientRepository } from './patient.repository';
import { PatientOrmEntity } from './patient.orm-entity';
import { Patient } from '../../domain/entities/patient.entity';

const makeOrm = (): PatientOrmEntity => {
  const e = new PatientOrmEntity();
  e.id = 'uuid-1'; e.idNumber = '12345678'; e.firstName = 'John'; e.lastName = 'Doe';
  e.email = 'john@test.com'; e.phone = '3001234567'; e.address = 'Calle 1'; e.city = 'Bogotá';
  e.createdAt = new Date(); e.updatedAt = new Date();
  return e;
};

const makePatient = () => Patient.create({
  id: 'uuid-1', idNumber: '12345678', firstName: 'John', lastName: 'Doe',
  email: 'john@test.com', phone: '3001234567', address: 'Calle 1', city: 'Bogotá',
});

const mockOrm = () => ({
  findOne: jest.fn(),
  findAndCount: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  count: jest.fn(),
  createQueryBuilder: jest.fn(),
});

describe('PatientRepository', () => {
  let repo: PatientRepository;
  let ormRepo: ReturnType<typeof mockOrm>;

  beforeEach(() => {
    ormRepo = mockOrm();
    repo = new PatientRepository(ormRepo as any);
  });

  it('should find patient by id', async () => {
    ormRepo.findOne.mockResolvedValue(makeOrm());
    const result = await repo.findById('uuid-1');
    expect(result).toBeInstanceOf(Patient);
    expect(result.firstName).toBe('John');
  });

  it('should return null when patient not found by id', async () => {
    ormRepo.findOne.mockResolvedValue(null);
    expect(await repo.findById('ghost')).toBeNull();
  });

  it('should find patient by id number', async () => {
    ormRepo.findOne.mockResolvedValue(makeOrm());
    const result = await repo.findByIdNumber('12345678');
    expect(result).toBeInstanceOf(Patient);
  });

  it('should return null when idNumber not found', async () => {
    ormRepo.findOne.mockResolvedValue(null);
    expect(await repo.findByIdNumber('0000')).toBeNull();
  });

  it('should return paginated patients', async () => {
    ormRepo.findAndCount.mockResolvedValue([[makeOrm(), makeOrm()], 2]);
    const result = await repo.findAll({ page: 1, limit: 10 });
    expect(result.data).toHaveLength(2);
    expect(result.total).toBe(2);
    expect(result.totalPages).toBe(1);
  });

  it('should save a patient', async () => {
    ormRepo.save.mockResolvedValue(makeOrm());
    const result = await repo.save(makePatient());
    expect(ormRepo.save).toHaveBeenCalledTimes(1);
    expect(result).toBeInstanceOf(Patient);
  });

  it('should update a patient', async () => {
    ormRepo.update.mockResolvedValue({ affected: 1 });
    ormRepo.findOne.mockResolvedValue({ ...makeOrm(), firstName: 'Jane' });
    const patient = makePatient().update({ firstName: 'Jane' });
    const result = await repo.update(patient);
    expect(ormRepo.update).toHaveBeenCalledTimes(1);
    expect(result).toBeInstanceOf(Patient);
  });

  it('should delete a patient', async () => {
    ormRepo.delete.mockResolvedValue({ affected: 1 });
    await repo.delete('uuid-1');
    expect(ormRepo.delete).toHaveBeenCalledWith('uuid-1');
  });

  it('should check existence by idNumber', async () => {
    ormRepo.count.mockResolvedValue(1);
    expect(await repo.existsByIdNumber('12345678')).toBe(true);
    ormRepo.count.mockResolvedValue(0);
    expect(await repo.existsByIdNumber('00000')).toBe(false);
  });

  it('should check existence by email', async () => {
    ormRepo.count.mockResolvedValue(1);
    expect(await repo.existsByEmail('john@test.com')).toBe(true);
  });
});
