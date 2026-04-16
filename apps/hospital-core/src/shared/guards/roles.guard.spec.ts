import { RolesGuard } from './roles.guard';
import { Reflector } from '@nestjs/core';
import { ExecutionContext } from '@nestjs/common';
import { UserRole } from '@app/shared/decorators/roles.decorator';
import { ForbiddenException } from '@app/shared/exceptions/forbidden.exception';

const mockContext = (role: string | null) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ user: role ? { role } : null }) }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext);

describe('RolesGuard (hospital-core)', () => {
  let guard: RolesGuard;
  let reflector: jest.Mocked<Reflector>;

  beforeEach(() => {
    reflector = { getAllAndOverride: jest.fn() } as any;
    guard = new RolesGuard(reflector);
  });

  it('should allow when no roles required', () => {
    reflector.getAllAndOverride.mockReturnValue(null);
    expect(guard.canActivate(mockContext(null))).toBe(true);
  });

  it('should allow empty roles array', () => {
    reflector.getAllAndOverride.mockReturnValue([]);
    expect(guard.canActivate(mockContext(null))).toBe(true);
  });

  it('should allow ADMIN on ADMIN-only route', () => {
    reflector.getAllAndOverride.mockReturnValue([UserRole.ADMIN]);
    expect(guard.canActivate(mockContext(UserRole.ADMIN))).toBe(true);
  });

  it('should allow DOCTOR on DOCTOR route', () => {
    reflector.getAllAndOverride.mockReturnValue([UserRole.ADMIN, UserRole.DOCTOR]);
    expect(guard.canActivate(mockContext(UserRole.DOCTOR))).toBe(true);
  });

  it('should throw ForbiddenException for wrong role', () => {
    reflector.getAllAndOverride.mockReturnValue([UserRole.ADMIN]);
    expect(() => guard.canActivate(mockContext(UserRole.RECEPTIONIST))).toThrow(ForbiddenException);
  });

  it('should throw ForbiddenException for null user', () => {
    reflector.getAllAndOverride.mockReturnValue([UserRole.DOCTOR]);
    expect(() => guard.canActivate(mockContext(null))).toThrow(ForbiddenException);
  });
});
