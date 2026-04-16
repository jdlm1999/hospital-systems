import { UserRepository } from './user.repository';
import { UserOrmEntity } from './user.orm-entity';
import { UserRole } from '@app/shared/decorators/roles.decorator';
import { User } from '../../domain/entities/user.entity';

const makeOrmUser = (): UserOrmEntity => {
  const e = new UserOrmEntity();
  e.id = 'uuid-1';
  e.email = 'test@test.com';
  e.passwordHash = 'hash';
  e.role = UserRole.DOCTOR;
  e.createdAt = new Date();
  return e;
};

const mockOrmRepo = () => ({
  findOne: jest.fn(),
  save: jest.fn(),
  count: jest.fn(),
});

describe('UserRepository', () => {
  let repo: UserRepository;
  let ormRepo: ReturnType<typeof mockOrmRepo>;

  beforeEach(() => {
    ormRepo = mockOrmRepo();
    repo = new UserRepository(ormRepo as any);
  });

  it('should find user by id and map to domain', async () => {
    ormRepo.findOne.mockResolvedValue(makeOrmUser());
    const result = await repo.findById('uuid-1');
    expect(result).toBeInstanceOf(User);
    expect(result.id).toBe('uuid-1');
    expect(result.role).toBe(UserRole.DOCTOR);
  });

  it('should return null when user not found by id', async () => {
    ormRepo.findOne.mockResolvedValue(null);
    const result = await repo.findById('ghost');
    expect(result).toBeNull();
  });

  it('should find user by email', async () => {
    ormRepo.findOne.mockResolvedValue(makeOrmUser());
    const result = await repo.findByEmail('test@test.com');
    expect(result).toBeInstanceOf(User);
    expect(result.email).toBe('test@test.com');
  });

  it('should return null when email not found', async () => {
    ormRepo.findOne.mockResolvedValue(null);
    expect(await repo.findByEmail('ghost@test.com')).toBeNull();
  });

  it('should save a new user and return domain entity', async () => {
    const user = User.create({ id: 'u1', email: 'new@test.com', passwordHash: 'hash', role: UserRole.ADMIN });
    ormRepo.save.mockResolvedValue({ ...makeOrmUser(), id: 'u1', email: 'new@test.com', role: UserRole.ADMIN });
    const result = await repo.save(user);
    expect(ormRepo.save).toHaveBeenCalledTimes(1);
    expect(result).toBeInstanceOf(User);
    expect(result.email).toBe('new@test.com');
  });

  it('should return true when email exists', async () => {
    ormRepo.count.mockResolvedValue(1);
    expect(await repo.exists('taken@test.com')).toBe(true);
  });

  it('should return false when email does not exist', async () => {
    ormRepo.count.mockResolvedValue(0);
    expect(await repo.exists('free@test.com')).toBe(false);
  });
});
