import { HealthController } from './health.controller';

describe('Auth HealthController', () => {
  it('should return status ok', () => {
    const ctrl = new HealthController();
    const result = ctrl.check();
    expect(result.status).toBe('ok');
    expect(result.service).toBe('auth-service');
    expect(result.timestamp).toBeDefined();
  });
});
