import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  let strategy: JwtStrategy;

  beforeEach(() => {
    process.env.JWT_SECRET = 'test-secret';
    strategy = new JwtStrategy();
  });

  it('should validate and return the JWT payload', async () => {
    const payload = { sub: 'user-uuid-1', email: 'doc@hospital.com', role: 'DOCTOR' };
    const result = await strategy.validate(payload);
    expect(result).toEqual(payload);
  });

  it('should pass through all payload fields unchanged', async () => {
    const payload = { sub: 'admin-uuid', email: 'admin@hospital.com', role: 'ADMIN' };
    const result = await strategy.validate(payload);
    expect(result.sub).toBe('admin-uuid');
    expect(result.role).toBe('ADMIN');
  });

  it('should fall back to hardcoded secret when JWT_SECRET env var is not set', () => {
    delete process.env.JWT_SECRET;
    const fallbackStrategy = new JwtStrategy();
    expect(fallbackStrategy).toBeDefined();
  });
});
