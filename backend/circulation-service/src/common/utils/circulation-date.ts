const DAY_MS = 24 * 60 * 60 * 1000;
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** 23:59:59 giờ Việt Nam của ngày chứa `date`, cộng thêm `addDays` ngày. */
export function endOfVietnamDay(date: Date, addDays = 0): Date {
  const dayIndex = Math.floor((date.getTime() + VIETNAM_OFFSET_MS) / DAY_MS);
  return new Date((dayIndex + addDays + 1) * DAY_MS - VIETNAM_OFFSET_MS - 1000);
}

/** Giá trị chỉ có ngày (YYYY-MM-DD) được hiểu là hết ngày đó theo giờ Việt Nam. */
export function parseDueDate(value: string): Date {
  return DATE_ONLY.test(value)
    ? new Date(`${value}T23:59:59+07:00`)
    : new Date(value);
}

/** Số ngày trễ, tính cả phần lẻ: trễ dưới 1 ngày vẫn là 1 ngày. */
export function calculateOverdueDays(dueDate: Date, at: Date): number {
  const diffMs = new Date(at).getTime() - new Date(dueDate).getTime();
  return diffMs > 0 ? Math.ceil(diffMs / DAY_MS) : 0;
}

/**
 * Hạn trả muộn nhất khi gia hạn: sách còn hạn tính từ hạn cũ,
 * sách đã quá hạn tính từ thời điểm duyệt.
 */
export function latestRenewalDueDate(
  currentDueDate: Date,
  now: Date,
  maxDays: number,
): Date {
  return endOfVietnamDay(now > currentDueDate ? now : currentDueDate, maxDays);
}

export function formatVietnamDate(date: Date): string {
  return date.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}
