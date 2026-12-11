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
 * - RENEWAL_MAX_COUNT: Số lần gia hạn tối đa cho mỗi chi tiết mượn.
 * - RENEWAL_MAX_DAYS: Số ngày gia hạn tối đa cho mỗi lần.
 * - RENEWAL_ALLOW_OVERDUE: Cho phép gia hạn sách đã quá hạn hay không ('true' | 'false').
 */
export const RENEWAL_POLICY_CONFIG = {
  MAX_RENEWALS_PER_ITEM: process.env.RENEWAL_MAX_COUNT
    ? Number(process.env.RENEWAL_MAX_COUNT)
    : null, // TODO: Chưa chốt số lần gia hạn tối đa
  MAX_EXTENSION_DAYS: process.env.RENEWAL_MAX_DAYS
    ? Number(process.env.RENEWAL_MAX_DAYS)
    : null, // TODO: Chưa chốt số ngày gia hạn tối đa
  ALLOW_RENEW_WHEN_OVERDUE:
    process.env.RENEWAL_ALLOW_OVERDUE === undefined
      ? null // TODO: Chưa chốt chính sách gia hạn khi đã quá hạn
      : process.env.RENEWAL_ALLOW_OVERDUE === 'true',
} as const;

/**
 * TODO (Nhóm thống nhất chính sách đặt trước và cấu hình qua biến môi trường):
 * - RESERVATION_MAX_ACTIVE_PER_READER: Số yêu cầu đặt trước đang mở tối đa của 1 độc giả.
 * - RESERVATION_HOLD_HOURS: Thời gian giữ sách (tính theo giờ) khi bản sao chuyển sang READY_FOR_PICKUP.
 */
export const RESERVATION_POLICY_CONFIG = {
  MAX_ACTIVE_RESERVATIONS_PER_READER: process.env
    .RESERVATION_MAX_ACTIVE_PER_READER
    ? Number(process.env.RESERVATION_MAX_ACTIVE_PER_READER)
    : null, // TODO: Chưa chốt số lượng đặt trước tối đa trên mỗi độc giả
  HOLD_DURATION_HOURS: process.env.RESERVATION_HOLD_HOURS
    ? Number(process.env.RESERVATION_HOLD_HOURS)
    : null, // TODO: Chưa chốt thời gian giữ sách khi sẵn sàng nhận
} as const;

/**
 * TODO (Nhóm thống nhất quy định xử lý vi phạm và cấu hình qua biến môi trường):
 * - VIOLATION_EXTRA_TYPES: Danh sách mã vi phạm mở rộng cho nhóm OTHER (nếu có).
 * - VIOLATION_AUTO_SUSPEND_THRESHOLD: Ngưỡng số vi phạm OPEN dẫn đến tạm khóa thẻ (chưa áp dụng tự động).
 */
export const VIOLATION_POLICY_CONFIG = {
  EXTRA_VIOLATION_CATEGORIES: process.env.VIOLATION_EXTRA_TYPES
    ? process.env.VIOLATION_EXTRA_TYPES.split(',').map((s) => s.trim())
    : [], // TODO: Chưa cấu hình danh mục vi phạm mở rộng
  AUTO_SUSPEND_READER_THRESHOLD: process.env.VIOLATION_AUTO_SUSPEND_THRESHOLD
    ? Number(process.env.VIOLATION_AUTO_SUSPEND_THRESHOLD)
    : null, // TODO: Chưa thống nhất hình thức xử lý khóa thẻ tự động
} as const;