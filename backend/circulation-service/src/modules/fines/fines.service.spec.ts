import type { DataSource, Repository } from 'typeorm';
import { FineStatus } from '../../common/enums/circulation.enum.js';
import type { Fine } from './entities/fine.entity.js';
import type { Violation } from './entities/violation.entity.js';
import { FinesService } from './fines.service.js';

describe('FinesService.updatePayment', () => {
  const createQueryRunner = jest.fn();
  const service = new FinesService(
    { createQueryRunner } as unknown as DataSource,
    {} as Repository<Fine>,
    {} as Repository<Violation>,
  );

  it.each([
    {},
    { status: FineStatus.UNPAID },
    { status: FineStatus.UNPAID, paidAmount: 1000 },
    { status: FineStatus.PARTIALLY_PAID },
  ])('từ chối %j trước khi mở transaction', async (dto) => {
    await expect(service.updatePayment('1', dto)).rejects.toMatchObject({ status: 400 });
    expect(createQueryRunner).not.toHaveBeenCalled();
  });
});
