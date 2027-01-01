import type { EntityManager } from 'typeorm';
import { ReservationStatus } from '../../common/enums/circulation.enum.js';
import type { CatalogClientService } from '../../integration/catalog-client.service.js';
import type { Reservation } from './entities/reservation.entity.js';
import { BORROW_REQUEST_NOTE, ReservationQueueService } from './reservation-queue.service.js';

describe('ReservationQueueService', () => {
  const catalog = {
    getAvailableCopyIds: jest.fn(),
    getCopyById: jest.fn(),
    updateCopyStatus: jest.fn(),
  };
  const queue = new ReservationQueueService(catalog as unknown as CatalogClientService);
  const manager = { find: jest.fn(), save: jest.fn((_entity, value) => Promise.resolve(value)) };
  const em = manager as unknown as EntityManager;

  const reserve = (id: number, notes: string | null = null) =>
    ({ id: String(id), readerId: id, notes, status: ReservationStatus.PENDING, reservationCode: `R${id}` }) as Reservation;
  const borrow = (id: number) => reserve(id, BORROW_REQUEST_NOTE);
  const given = (pending: Reservation[], shelf: string[]) => {
    manager.find.mockResolvedValue(pending);
    catalog.getAvailableCopyIds.mockResolvedValue(shelf);
  };

  beforeEach(() => jest.clearAllMocks());

  it('giữ bản vừa trả cho người đặt trước đầu tiên trong 7 ngày', async () => {
    given([reserve(1), reserve(2)], []);
    const held = await queue.holdForNext(em, '9', '50');
    expect(held).toMatchObject({ id: '1', bookCopyId: '50', status: ReservationStatus.READY_FOR_PICKUP });
    const days = (held!.expiresAt!.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeCloseTo(7, 3);
  });

  it('không giữ cho ai khi chỉ có đăng ký mượn', async () => {
    given([borrow(1)], []);
    await expect(queue.holdForNext(em, '9', '50')).resolves.toBeNull();
  });

  it('để bản vừa trả trên kệ khi người đăng ký mượn trước đó chưa có bản nào', async () => {
    given([borrow(1), reserve(2)], ['50']);
    await expect(queue.holdForNext(em, '9', '50')).resolves.toBeNull();
    given([borrow(1), reserve(2)], ['50', '51']);
    await expect(queue.holdForNext(em, '9', '50')).resolves.toMatchObject({ id: '2' });
  });

  it('không đưa về kệ bản đã bị đánh dấu hư hỏng', async () => {
    given([reserve(1)], []);
    catalog.getCopyById.mockResolvedValue({ status: 'DAMAGED' });
    await expect(queue.releaseCopy(em, '9', '50')).resolves.toBeNull();
    expect(catalog.updateCopyStatus).not.toHaveBeenCalled();
  });

  it('giữ bản trên kệ cho người đặt trước nhưng chừa phần của đăng ký mượn', async () => {
    given([borrow(1), reserve(2), reserve(3)], ['50', '51']);
    await expect(queue.holdShelfCopies(em, '9')).resolves.toEqual(['50']);
  });

  it('chặn người đến sau khi sách trên kệ chỉ đủ cho người đăng ký trước', async () => {
    given([borrow(1), borrow(2)], ['50']);
    await expect(queue.assertMayTakeFromShelf(em, '9', ['50'])).rejects.toMatchObject({ status: 409 });
    await expect(queue.assertMayTakeFromShelf(em, '9', ['50'], '2')).rejects.toMatchObject({ status: 409 });
    await expect(queue.assertMayTakeFromShelf(em, '9', ['50'], '1')).resolves.toBeUndefined();
    await expect(queue.assertMayTakeFromShelf(em, '9', ['51'], '1')).rejects.toMatchObject({ status: 409 });
  });

  it('chỉ tính người chờ mà sách trên kệ không đủ', async () => {
    given([borrow(1)], ['50']);
    await expect(queue.countWaitingWithoutCopy(em, '9', 7)).resolves.toBe(0);
    given([reserve(1), reserve(7)], []);
    await expect(queue.countWaitingWithoutCopy(em, '9', 7)).resolves.toBe(1);
  });
});
