import { UnauthorizedException } from '@nestjs/common';
import { ReaderPortalController } from './reader-portal.controller.js';
import type { ReaderClientService } from '../../integration/reader-client.service.js';
import type { LoansService } from '../loans/loans.service.js';
import type { RenewalsService } from '../renewals/renewals.service.js';
import type { ReservationsService } from '../reservations/reservations.service.js';
import type { ViolationsService } from '../violations/violations.service.js';
import type { FinesService } from '../fines/fines.service.js';

describe('ReaderPortalController', () => {
  const auth = 'Bearer test-token';
  const profile = { id: 7, fullName: 'Test Reader', cardStatus: 'ACTIVE' };
  const empty = { data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } };
  const reader = { getCurrentReader: jest.fn() };
  const loans = { findAllLoans: jest.fn() };
  const renewals = { findByReader: jest.fn(), createRenewalRequest: jest.fn() };
  const reservations = { findByReader: jest.fn(), createReservation: jest.fn(), cancelReservation: jest.fn() };
  const violations = { findByReader: jest.fn() };
  const fines = { findByReader: jest.fn() };
  const controller = new ReaderPortalController(
    reader as unknown as ReaderClientService,
    loans as unknown as LoansService,
    renewals as unknown as RenewalsService,
    reservations as unknown as ReservationsService,
    violations as unknown as ViolationsService,
    fines as unknown as FinesService,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    reader.getCurrentReader.mockResolvedValue(profile);
    loans.findAllLoans.mockResolvedValue(empty);
  });

  it('uses readerId from verified profile instead of query or JWT subject', async () => {
    await controller.listLoans(auth, { readerId: 999, page: 1 });
    expect(reader.getCurrentReader).toHaveBeenCalledWith(auth);
    expect(loans.findAllLoans).toHaveBeenCalledWith(
      { readerId: 7, page: 1 }, { roles: ['READER'], isStaff: false, readerId: 7 },
    );
  });

  it('scopes all activity lists to the current reader', async () => {
    const query = { readerId: 999 };
    await controller.listRenewals(auth, query);
    await controller.listReservations(auth, query);
    await controller.listViolations(auth, query);
    await controller.listFines(auth, query);
    for (const service of [renewals, reservations, violations, fines]) {
      expect(service.findByReader).toHaveBeenCalledWith(7, query);
    }
  });

  it('passes only verified reader identity for renewals', async () => {
    const dto = { loanDetailId: '12', requestedDueDate: '2027-01-15' };
    await controller.createRenewal(auth, dto);
    expect(renewals.createRenewalRequest).toHaveBeenCalledWith({ ...dto, readerId: 7 }, auth, profile);
  });

  it('scopes reserve and cancel operations', async () => {
    await controller.createReservation(auth, { bookId: '42' });
    await controller.cancelReservation(auth, '2', {});
    expect(reservations.createReservation).toHaveBeenCalledWith({ bookId: '42', readerId: 7 }, auth, profile);
    expect(reservations.cancelReservation).toHaveBeenCalledWith('2', { readerId: 7 }, auth);
  });

  it('stops before calling business services when token is invalid', async () => {
    reader.getCurrentReader.mockRejectedValue(new UnauthorizedException());
    await expect(controller.listLoans(auth, {})).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(controller.createReservation(auth, { bookId: '42' })).rejects.toBeInstanceOf(UnauthorizedException);
    expect(loans.findAllLoans).not.toHaveBeenCalled();
    expect(reservations.createReservation).not.toHaveBeenCalled();
  });
});
