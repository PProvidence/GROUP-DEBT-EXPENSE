import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('returns an ok status', () => {
    const controller = new HealthController();
    expect(controller.getHealth().status).toBe('ok');
  });
});
