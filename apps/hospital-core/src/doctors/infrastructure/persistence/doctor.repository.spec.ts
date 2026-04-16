import { DoctorRepository } from './doctor.repository';
import { DoctorOrmEntity } from './doctor.orm-entity';
import { Doctor } from '../../domain/entities/doctor.entity';

const makeOrm = (): DoctorOrmEntity => {
  const e = new DoctorOrmEntity();
  e.id = 'doc-uuid-1'; e.idNumber = '99887766'; e.firstName = 'Ana'; e.lastName = 'García';
  e.email = 'ana@hospital.com'; e.phone = '3001112233'; e.address = 'Av 1'; e.city = 'Bogotá';
  e.licenseNumber = 'MED-123'; e.hireDate = new Date('2020-01-15');
  e.createdAt = new Date(); e.updatedAt = new Date();
  return e;
};

const makeDoctor = () => Doctor.create({
  id: 'doc-uuid-1', idNumber: '99887766', firstName: 'Ana', lastName: 'García',
  email: 'ana@hospital.com', phone: '3001112233', address: 'Av 1', city: 'Bogotá',
  licenseNumber: 'MED-123', hireDate: new Date('2020-01-15'),
});

const mockOrmRepo = () => ({
  findOne: jest.fn(), findAndCount: jest.fn(), save: jest.fn(),
  update: jest.fn(), delete: jest.fn(), count: jest.fn(),
  find: jest.fn(), createQueryBuilder: jest.fn(),
});

const mockApptRepo = () => ({
  createQueryBuilder: jest.fn(),
});

describe('DoctorRepository', () => {
  let repo: DoctorRepository;
  let ormRepo: ReturnType<typeof mockOrmRepo>;
  let apptRepo: ReturnType<typeof mockApptRepo>;

  beforeEach(() => {
    ormRepo = mockOrmRepo();
    apptRepo = mockApptRepo();
    repo = new DoctorRepository(ormRepo as any, apptRepo as any);
  });

  it('should find doctor by id', async () => {
    ormRepo.findOne.mockResolvedValue(makeOrm());
    const result = await repo.findById('doc-uuid-1');
    expect(result).toBeInstanceOf(Doctor);
    expect(result.licenseNumber).toBe('MED-123');
  });

  it('should return null when not found by id', async () => {
    ormRepo.findOne.mockResolvedValue(null);
    expect(await repo.findById('ghost')).toBeNull();
  });

  it('should find doctor by id number', async () => {
    ormRepo.findOne.mockResolvedValue(makeOrm());
    const result = await repo.findByIdNumber('99887766');
    expect(result).toBeInstanceOf(Doctor);
  });

  it('should return null when idNumber not found', async () => {
    ormRepo.findOne.mockResolvedValue(null);
    expect(await repo.findByIdNumber('0000')).toBeNull();
  });

  it('should return paginated doctors', async () => {
    ormRepo.findAndCount.mockResolvedValue([[makeOrm()], 1]);
    const result = await repo.findAll({ page: 1, limit: 10 });
    expect(result.data).toHaveLength(1);
    expect(result.total).toBe(1);
  });

  it('should find available doctors when no one is busy', async () => {
    const qb: any = { select: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(), getRawMany: jest.fn().mockResolvedValue([]) };
    apptRepo.createQueryBuilder.mockReturnValue(qb);
    ormRepo.find.mockResolvedValue([makeOrm()]);
    const result = await repo.findAvailableByDate(new Date());
    expect(result).toHaveLength(1);
  });

  it('should find available doctors excluding busy ones', async () => {
    const qb: any = { select: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(), getRawMany: jest.fn().mockResolvedValue([{ doctorId: 'doc-uuid-1' }]) };
    apptRepo.createQueryBuilder.mockReturnValue(qb);
    const qb2: any = { where: jest.fn().mockReturnThis(), getMany: jest.fn().mockResolvedValue([]) };
    ormRepo.createQueryBuilder.mockReturnValue(qb2);
    const result = await repo.findAvailableByDate(new Date());
    expect(result).toHaveLength(0);
  });

  it('should save a doctor', async () => {
    ormRepo.save.mockResolvedValue(makeOrm());
    const result = await repo.save(makeDoctor());
    expect(result).toBeInstanceOf(Doctor);
  });

  it('should update a doctor', async () => {
    ormRepo.update.mockResolvedValue({ affected: 1 });
    ormRepo.findOne.mockResolvedValue(makeOrm());
    const result = await repo.update(makeDoctor());
    expect(ormRepo.update).toHaveBeenCalledTimes(1);
    expect(result).toBeInstanceOf(Doctor);
  });

  it('should delete a doctor', async () => {
    ormRepo.delete.mockResolvedValue({ affected: 1 });
    await repo.delete('doc-uuid-1');
    expect(ormRepo.delete).toHaveBeenCalledWith('doc-uuid-1');
  });

  it('should check existence by idNumber', async () => {
    ormRepo.count.mockResolvedValue(1);
    expect(await repo.existsByIdNumber('99887766')).toBe(true);
  });

  it('should check existence by email', async () => {
    ormRepo.count.mockResolvedValue(0);
    expect(await repo.existsByEmail('nobody@test.com')).toBe(false);
  });

  it('should check existence by license', async () => {
    ormRepo.count.mockResolvedValue(1);
    expect(await repo.existsByLicense('MED-123')).toBe(true);
  });
});
