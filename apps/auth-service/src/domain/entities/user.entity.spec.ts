import { User } from './user.entity';
import { UserRole } from '@app/shared/decorators/roles.decorator';

describe('User Entity', () => {
  it('should create a user with all fields', () => {
    const user = User.create({
      id: 'uuid-1',
      email: 'admin@hospital.com',
      passwordHash: '$2b$10$hashedpassword',
      role: UserRole.ADMIN,
    });
    expect(user.id).toBe('uuid-1');
    expect(user.email).toBe('admin@hospital.com');
    expect(user.role).toBe(UserRole.ADMIN);
    expect(user.createdAt).toBeInstanceOf(Date);
  });

  it('should check role correctly with hasRole()', () => {
    const user = User.create({ id: 'u1', email: 'doc@h.com', passwordHash: 'hash', role: UserRole.DOCTOR });
    expect(user.hasRole(UserRole.DOCTOR)).toBe(true);
    expect(user.hasRole(UserRole.ADMIN)).toBe(false);
    expect(user.hasRole(UserRole.RECEPTIONIST)).toBe(false);
  });

  it('should construct correctly with new User()', () => {
    const date = new Date();
    const user = new User('u2', 'rec@h.com', 'hash', UserRole.RECEPTIONIST, date);
    expect(user.passwordHash).toBe('hash');
    expect(user.createdAt).toBe(date);
  });
});
