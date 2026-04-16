import { RolesGuard } from './roles.guard';
import { Reflector } from '@nestjs/core';
import { ExecutionContext } from '@nestjs/common';
import { UserRole } from '@app/shared/decorators/roles.decorator';
import { ForbiddenException } from '@app/shared/exceptions/forbidden.exception';

const mockContext = (userRole: string | null) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ user: userRole ? { role: userRole } : null }) }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext);

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: jest.Mocked<Reflector>;

  beforeEach(() => {
    reflector = { getAllAndOverride: jest.fn() } as any;
    guard = new RolesGuard(reflector);
  });

  it('should allow access when no roles are required', () => {
    reflector.getAllAndOverride.mockReturnValue(null);
    expect(guard.canActivate(mockContext(null))).toBe(true);
  });

  it('should allow access when user has required role', () => {
    reflector.getAllAndOverride.mockReturnValue([UserRole.DOCTOR]);
    expect(guard.canActivate(mockContext(UserRole.DOCTOR))).toBe(true);
  });

  it('should allow ADMIN access to any role-restricted route', () => {
    reflector.getAllAndOverride.mockReturnValue([UserRole.ADMIN]);
    expect(guard.canActivate(mockContext(UserRole.ADMIN))).toBe(true);
  });

  it('should throw ForbiddenException when user lacks required role', () => {
    reflector.getAllAndOverride.mockReturnValue([UserRole.ADMIN]);
    expect(() => guard.canActivate(mockContext(UserRole.RECEPTIONIST))).toThrow(ForbiddenException);
  });

  it('should throw ForbiddenException when user is null', () => {
    reflector.getAllAndOverride.mockReturnValue([UserRole.DOCTOR]);
    expect(() => guard.canActivate(mockContext(null))).toThrow(ForbiddenException);
  });
});
