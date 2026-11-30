export const CIRCULATION_RULES = {
  DEFAULT_LOAN_DAYS: 14,
  MAX_ACTIVE_BOOKS_PER_READER: 5,
  IDEMPOTENCY_TTL_MS: 5 * 60 * 1000, // 5 phút chống gọi trùng request
  OVERDUE_FINE_PER_DAY: 5000, // 5.000 VNĐ / ngày trễ hạn
  DAMAGED_BOOK_DEFAULT_FINE: 50000, // 50.000 VNĐ mặc định nếu làm hư hỏng sách
  LOST_BOOK_DEFAULT_FINE: 150000, // 150.000 VNĐ mặc định nếu làm mất sách
} as const;

/**
 * TODO (Nhóm thống nhất chính sách gia hạn và cấu hình qua biến môi trường):
 * - RENEWAL_MAX_COUNT: Số lần gia hạn tối đa cho mỗi chi tiết mượn (ví dụ: 1 hoặc 2 lần).
 * - RENEWAL_MAX_DAYS: Số ngày gia hạn tối đa cho mỗi lần (ví dụ: 7 hoặc 14 ngày).
 * - RENEWAL_ALLOW_OVERDUE: Cho phép gia hạn sách đã quá hạn hay không ('true' | 'false').
 */
export const RENEWAL_POLICY_CONFIG = {
  MAX_RENEWALS_PER_ITEM: process.env.RENEWAL_MAX_COUNT
    ? Number(process.env.RENEWAL_MAX_COUNT)
    : 1, // TODO: Chưa chốt số lần gia hạn tối đa
  MAX_EXTENSION_DAYS: process.env.RENEWAL_MAX_DAYS
    ? Number(process.env.RENEWAL_MAX_DAYS)
    : 7, // TODO: Chưa chốt số ngày gia hạn tối đa
  ALLOW_RENEW_WHEN_OVERDUE:
    process.env.RENEWAL_ALLOW_OVERDUE === undefined
      ? true // TODO: Chưa chốt chính sách gia hạn khi đã quá hạn
      : process.env.RENEWAL_ALLOW_OVERDUE === 'true',
} as const;