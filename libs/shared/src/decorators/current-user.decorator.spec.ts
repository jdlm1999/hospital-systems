import { ExecutionContext } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { CurrentUser, JwtPayload } from './current-user.decorator';

function getParamDecoratorFactory(decorator: ParameterDecorator) {
  class TestController {
    public test(_value: unknown) {}
  }
  decorator(TestController.prototype, 'test', 0);
  const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, TestController, 'test');
  return args[Object.keys(args)[0]].factory as (data: unknown, ctx: ExecutionContext) => JwtPayload;
}

describe('CurrentUser decorator', () => {
  it('should return request.user from ExecutionContext', () => {
    const factory = getParamDecoratorFactory(CurrentUser());

    const mockUser: JwtPayload = { sub: 'uuid-1', email: 'user@test.com', role: 'ADMIN' };
    const mockCtx = {
      switchToHttp: () => ({
        getRequest: () => ({ user: mockUser }),
      }),
    } as unknown as ExecutionContext;

    const result = factory(undefined, mockCtx);
    expect(result).toBe(mockUser);
    expect(result.sub).toBe('uuid-1');
    expect(result.email).toBe('user@test.com');
    expect(result.role).toBe('ADMIN');
  });
});
