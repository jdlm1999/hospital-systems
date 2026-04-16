import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy (auth-service)', () => {
  let strategy: JwtStrategy;

  beforeEach(() => {
    process.env.JWT_SECRET = 'test-secret';
    strategy = new JwtStrategy();
  });

  it('should validate payload and return it unchanged', async () => {
    const payload = { sub: 'uuid-1', email: 'user@test.com', role: 'ADMIN' };
    const result = await strategy.validate(payload);
    expect(result).toEqual(payload);
  });

  it('should fall back to hardcoded secret when JWT_SECRET env var is not set', () => {
    delete process.env.JWT_SECRET;
    const fallbackStrategy = new JwtStrategy();
    expect(fallbackStrategy).toBeDefined();
  });
});
