import type { EntityManager } from 'typeorm';
import { lockReader } from './reader-lock.js';

const managerReturning = (result: unknown) => {
  const query = jest.fn().mockResolvedValue(result);
  return { query, manager: { query } as unknown as EntityManager };
};

describe('lockReader', () => {
  it.each([0, 1])('đi tiếp khi có khóa (mã %i)', async (result) => {
    const { query, manager } = managerReturning([{ result }]);
    await expect(lockReader(manager, 7)).resolves.toBeUndefined();
    expect(query.mock.calls[0][1][0]).toBe('circulation:reader:7');
  });

  it.each([[[{ result: -1 }]], [[{ result: -3 }]], [[]], [undefined]])(
    'báo 409 khi không lấy được khóa: %j',
    async (rows) => {
      const { manager } = managerReturning(rows);
      await expect(lockReader(manager, 7)).rejects.toMatchObject({ status: 409 });
    },
  );
});
