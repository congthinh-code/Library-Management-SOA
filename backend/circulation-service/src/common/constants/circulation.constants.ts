export const CIRCULATION_RULES = {
  DEFAULT_LOAN_DAYS: 14,
  MAX_ACTIVE_BOOKS_PER_READER: 5,
  IDEMPOTENCY_TTL_MS: 5 * 60 * 1000, // 5 phút chống gọi trùng request
  OVERDUE_FINE_PER_DAY: 5000, // 5.000 VNĐ / ngày trễ hạn
  DAMAGED_BOOK_DEFAULT_FINE: 50000, // 50.000 VNĐ mặc định nếu làm hư hỏng sách
  LOST_BOOK_DEFAULT_FINE: 150000, // 150.000 VNĐ mặc định nếu làm mất sách
} as const;

// Đọc biến môi trường khi dùng, không đọc lúc nạp file: lúc đó ConfigModule
// chưa nạp .env nên mọi giá trị trong .env đều bị bỏ qua.
function envInteger<T extends number | null>(name: string, fallback: T): number | T {
  const raw = process.env[name]?.trim();
  return raw && /^\d+$/.test(raw) ? Number(raw) : fallback;
}

/**
 * Chính sách gia hạn (nhóm chốt ngày 31/12/2026):
 * - RENEWAL_MAX_COUNT: Số lần gia hạn tối đa cho mỗi cuốn sách mượn. Mặc định 1.
 * - RENEWAL_MAX_DAYS: Số ngày gia hạn tối đa. Mặc định 7.
 * - RENEWAL_ALLOW_OVERDUE: Đặt 'false' để không cho gia hạn sách đã quá hạn. Mặc định cho phép.
 */
export const RENEWAL_POLICY_CONFIG = {
  get MAX_RENEWALS_PER_ITEM() {
    return envInteger('RENEWAL_MAX_COUNT', 1);
  },
  get MAX_EXTENSION_DAYS() {
    return envInteger('RENEWAL_MAX_DAYS', 7);
  },
  get ALLOW_RENEW_WHEN_OVERDUE() {
    return process.env.RENEWAL_ALLOW_OVERDUE?.trim().toLowerCase() !== 'false';
  },
};

/**
 * Chính sách đặt trước:
 * - RESERVATION_MAX_ACTIVE_PER_READER: Số yêu cầu đặt trước đang mở tối đa của 1 độc giả. Mặc định 5, bằng số cuốn được mượn.
 * - RESERVATION_HOLD_HOURS: Số giờ giữ sách khi sẵn sàng nhận. Mặc định 168 giờ (7 ngày).
 */
export const RESERVATION_POLICY_CONFIG = {
  get MAX_ACTIVE_RESERVATIONS_PER_READER() {
    return envInteger(
      'RESERVATION_MAX_ACTIVE_PER_READER',
      CIRCULATION_RULES.MAX_ACTIVE_BOOKS_PER_READER,
    );
  },
  get HOLD_DURATION_HOURS() {
    return envInteger('RESERVATION_HOLD_HOURS', 168);
  },
};

/**
 * TODO (Nhóm thống nhất quy định xử lý vi phạm và cấu hình qua biến môi trường):
 * - VIOLATION_EXTRA_TYPES: Danh sách mã vi phạm mở rộng cho nhóm OTHER (nếu có).
 * - VIOLATION_AUTO_SUSPEND_THRESHOLD: Ngưỡng số vi phạm OPEN dẫn đến tạm khóa thẻ (chưa áp dụng tự động).
 */
export const VIOLATION_POLICY_CONFIG = {
  get EXTRA_VIOLATION_CATEGORIES() {
    return (process.env.VIOLATION_EXTRA_TYPES ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  },
  get AUTO_SUSPEND_READER_THRESHOLD() {
    return envInteger('VIOLATION_AUTO_SUSPEND_THRESHOLD', null);
  },
};
