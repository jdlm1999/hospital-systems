import { Test, TestingModule } from '@nestjs/testing';
import { CommandBus } from '@nestjs/cqrs';
import { AuthController } from './auth.controller';
import { UserRole } from '@app/shared/decorators/roles.decorator';

describe('AuthController', () => {
  let controller: AuthController;
  let commandBus: jest.Mocked<CommandBus>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: CommandBus, useValue: { execute: jest.fn() } },
      ],
    }).compile();
    controller = module.get(AuthController);
    commandBus = module.get(CommandBus);
  });

  it('should call commandBus on register', async () => {
    commandBus.execute.mockResolvedValue({ accessToken: 'jwt', userId: 'u1', role: UserRole.DOCTOR });
    const dto = { email: 'doc@test.com', password: 'pass1234', role: UserRole.DOCTOR };
    const result = await controller.register(dto as any);
    expect(commandBus.execute).toHaveBeenCalledTimes(1);
    expect(result).toHaveProperty('accessToken');
  });

  it('should call commandBus on login', async () => {
    commandBus.execute.mockResolvedValue({ accessToken: 'jwt2', userId: 'u1', role: UserRole.RECEPTIONIST });
    const result = await controller.login({ email: 'r@test.com', password: 'pass1234' } as any);
    expect(commandBus.execute).toHaveBeenCalledTimes(1);
    expect(result.role).toBe(UserRole.RECEPTIONIST);
  });

  it('should return user payload from me()', () => {
    const payload = { sub: 'u1', email: 'doc@test.com', role: 'DOCTOR' };
    const result = controller.me(payload as any);
    expect(result).toEqual(payload);
  });
});
