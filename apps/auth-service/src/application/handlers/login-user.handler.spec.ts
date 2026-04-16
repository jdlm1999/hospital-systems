import { LoginUserHandler } from './login-user.handler';
import { LoginUserCommand } from '../commands/login-user.command';
import { IUserRepository } from '../../domain/repositories/user.repository.interface';
import { NotFoundException } from '@app/shared/exceptions/not-found.exception';
import { ValidationException } from '@app/shared/exceptions/validation.exception';
import { UserRole } from '@app/shared/decorators/roles.decorator';

describe('LoginUserHandler', () => {
  let handler: LoginUserHandler;
  let userRepository: jest.Mocked<IUserRepository>;
  let jwtService: { sign: jest.Mock };

  const mockUser = {
    id: 'uuid-1',
    email: 'doctor@hospital.com',
    passwordHash: '$2b$10$hashedpassword',
    role: UserRole.DOCTOR,
    createdAt: new Date(),
    hasRole: jest.fn(),
  };

  beforeEach(() => {
    userRepository = {
      findById: jest.fn(),
      findByEmail: jest.fn(),
      save: jest.fn(),
      exists: jest.fn(),
    };
    jwtService = { sign: jest.fn().mockReturnValue('jwt.token.here') };
    handler = new LoginUserHandler(userRepository as any, jwtService as any);
  });

  it('should return access token for valid credentials', async () => {
    userRepository.findByEmail.mockResolvedValue(mockUser as any);
    // Mock bcrypt compare to return true
    jest.spyOn(require('bcrypt'), 'compare').mockResolvedValue(true as never);

    const command = new LoginUserCommand('doctor@hospital.com', 'correctpassword');
    const result = await handler.execute(command);

    expect(result).toHaveProperty('accessToken', 'jwt.token.here');
    expect(result.role).toBe(UserRole.DOCTOR);
  });

  it('should throw NotFoundException when user does not exist', async () => {
    userRepository.findByEmail.mockResolvedValue(null);
    const command = new LoginUserCommand('nobody@hospital.com', 'pass');

    await expect(handler.execute(command)).rejects.toThrow(NotFoundException);
  });

  it('should throw ValidationException when password is incorrect', async () => {
    userRepository.findByEmail.mockResolvedValue(mockUser as any);
    jest.spyOn(require('bcrypt'), 'compare').mockResolvedValue(false as never);

    const command = new LoginUserCommand('doctor@hospital.com', 'wrongpassword');
    await expect(handler.execute(command)).rejects.toThrow(ValidationException);
  });
});
