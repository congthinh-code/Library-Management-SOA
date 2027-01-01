import {
  RENEWAL_POLICY_CONFIG,
  RESERVATION_POLICY_CONFIG,
} from './circulation.constants.js';

describe('Cấu hình chính sách', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('dùng quy tắc đã chốt khi không cấu hình', () => {
    delete process.env.RENEWAL_MAX_COUNT;
    delete process.env.RENEWAL_MAX_DAYS;
    delete process.env.RENEWAL_ALLOW_OVERDUE;
    delete process.env.RESERVATION_HOLD_HOURS;
    expect(RENEWAL_POLICY_CONFIG.MAX_RENEWALS_PER_ITEM).toBe(1);
    expect(RENEWAL_POLICY_CONFIG.MAX_EXTENSION_DAYS).toBe(7);
    expect(RENEWAL_POLICY_CONFIG.ALLOW_RENEW_WHEN_OVERDUE).toBe(true);
    expect(RESERVATION_POLICY_CONFIG.HOLD_DURATION_HOURS).toBe(168);
  });

  it('nhận giá trị được nạp sau khi file đã được import', () => {
    process.env.RENEWAL_MAX_COUNT = '3';
    process.env.RENEWAL_MAX_DAYS = 'abc';
    process.env.RENEWAL_ALLOW_OVERDUE = 'false';
    expect(RENEWAL_POLICY_CONFIG.MAX_RENEWALS_PER_ITEM).toBe(3);
    expect(RENEWAL_POLICY_CONFIG.MAX_EXTENSION_DAYS).toBe(7);
    expect(RENEWAL_POLICY_CONFIG.ALLOW_RENEW_WHEN_OVERDUE).toBe(false);
  });
});
