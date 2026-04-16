import { RegisterUserHandler } from './register-user.handler';
import { RegisterUserCommand } from '../commands/register-user.command';
import { IUserRepository } from '../../domain/repositories/user.repository.interface';
import { ConflictException } from '@app/shared/exceptions/conflict.exception';
import { UserRole } from '@app/shared/decorators/roles.decorator';

describe('RegisterUserHandler', () => {
  let handler: RegisterUserHandler;
  let userRepository: jest.Mocked<IUserRepository>;
  let jwtService: { sign: jest.Mock };

  beforeEach(() => {
    userRepository = {
      findById: jest.fn(),
      findByEmail: jest.fn(),
      save: jest.fn(),
      exists: jest.fn(),
    };
    jwtService = { sign: jest.fn().mockReturnValue('mocked.jwt.token') };
    handler = new RegisterUserHandler(userRepository as any, jwtService as any);
  });

  it('should register a new user and return a token', async () => {
    userRepository.exists.mockResolvedValue(false);
    userRepository.save.mockResolvedValue({
      id: 'uuid-1',
      email: 'test@test.com',
      passwordHash: 'hashed',
      role: UserRole.RECEPTIONIST,
      createdAt: new Date(),
      hasRole: jest.fn(),
    });

    const command = new RegisterUserCommand('test@test.com', 'password123', UserRole.RECEPTIONIST);
    const result = await handler.execute(command);

    expect(userRepository.exists).toHaveBeenCalledWith('test@test.com');
    expect(userRepository.save).toHaveBeenCalled();
    expect(result).toHaveProperty('accessToken', 'mocked.jwt.token');
    expect(result).toHaveProperty('userId');
    expect(result).toHaveProperty('role', UserRole.RECEPTIONIST);
  });

  it('should throw ConflictException when email already exists', async () => {
    userRepository.exists.mockResolvedValue(true);
    const command = new RegisterUserCommand('existing@test.com', 'password123', UserRole.RECEPTIONIST);

    await expect(handler.execute(command)).rejects.toThrow(ConflictException);
    expect(userRepository.save).not.toHaveBeenCalled();
  });

  it('should hash the password before saving', async () => {
    userRepository.exists.mockResolvedValue(false);
    userRepository.save.mockImplementation(async (user) => user);

    const command = new RegisterUserCommand('test@test.com', 'plaintext', UserRole.DOCTOR);
    await handler.execute(command);

    const savedUser = userRepository.save.mock.calls[0][0];
    expect(savedUser.passwordHash).not.toBe('plaintext');
    expect(savedUser.passwordHash.length).toBeGreaterThan(20);
  });
});
