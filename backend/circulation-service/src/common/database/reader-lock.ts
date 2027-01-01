import { ConflictException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

const LOCK_TIMEOUT_MS = 10_000;

/**
 * Khóa theo độc giả đến khi transaction kết thúc, để các thao tác mượn, trả,
 * gia hạn, vi phạm và nộp phạt của cùng một độc giả chạy lần lượt.
 *
 * Gọi bên trong transaction, rồi đọc lại dữ liệu sau khi có khóa. Mọi truy vấn
 * sau đó phải dùng chính `manager` này: dùng repository khác sẽ xin thêm kết nối
 * và có thể treo khi các yêu cầu đang chờ khóa đã giữ hết kết nối.
 */
export async function lockReader(
  manager: EntityManager,
  readerId: number,
): Promise<void> {
  await acquireLock(
    manager,
    `circulation:reader:${Number(readerId)}`,
    'Độc giả này đang có giao dịch khác được xử lý. Vui lòng thử lại.',
  );
}

/**
 * Khóa hàng đợi của các đầu sách. Khi cần cả hai loại khóa, luôn gọi lockReader trước
 * và khóa mọi đầu sách trong một lần gọi, để các giao dịch không chờ vòng lẫn nhau.
 */
export async function lockBooks(
  manager: EntityManager,
  bookIds: string[],
): Promise<void> {
  for (const bookId of [...new Set(bookIds.map(String))].sort()) {
    await acquireLock(
      manager,
      `circulation:book:${bookId}`,
      'Đầu sách này đang có giao dịch khác được xử lý. Vui lòng thử lại.',
    );
  }
}

async function acquireLock(
  manager: EntityManager,
  resource: string,
  busyMessage: string,
): Promise<void> {
  const rows: Array<{ result: number }> = await manager.query(
    `DECLARE @result INT;
     EXEC @result = sp_getapplock
       @Resource = @0,
       @LockMode = 'Exclusive',
       @LockOwner = 'Transaction',
       @LockTimeout = @1;
     SELECT @result AS result;`,
    [resource, LOCK_TIMEOUT_MS],
  );

  // 0 hoặc 1: đã có khóa. Số âm: hết thời gian chờ, bị hủy hoặc lỗi.
  if (!(Number(rows?.[0]?.result) >= 0)) {
    throw new ConflictException(busyMessage);
  }
}
