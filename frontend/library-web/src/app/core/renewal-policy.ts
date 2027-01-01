// Khớp với quy tắc ở Circulation Service. Backend vẫn là nơi quyết định cuối cùng.
export const RENEWAL_MAX_COUNT = 1;
export const RENEWAL_MAX_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Ngày theo giờ Việt Nam, dạng YYYY-MM-DD cho ô chọn ngày. */
export function ngayVietNam(value: string | Date, addDays = 0): string {
  const time = new Date(value).getTime() + 7 * 60 * 60 * 1000 + addDays * DAY_MS;
  return new Date(time).toISOString().slice(0, 10);
}

/** Khoảng ngày được chọn: còn hạn thì tính từ hạn cũ, quá hạn thì tính từ hôm nay. */
export function khoangGiaHan(dueDate: string, now = new Date()) {
  const lateMs = now.getTime() - new Date(dueDate).getTime();
  const sauHanCu = ngayVietNam(dueDate, 1);
  const homNay = ngayVietNam(now);
  return {
    min: sauHanCu > homNay ? sauHanCu : homNay,
    max: ngayVietNam(lateMs > 0 ? now : dueDate, RENEWAL_MAX_DAYS),
    soNgayTre: lateMs > 0 ? Math.ceil(lateMs / DAY_MS) : 0,
  };
}
