import { HealthController } from './health.controller';

describe('Core HealthController', () => {
  it('should return status ok', () => {
    const ctrl = new HealthController();
    const result = ctrl.check();
    expect(result.status).toBe('ok');
    expect(result.service).toBe('hospital-core');
    expect(result.timestamp).toBeDefined();
  });
});
