import { ExecutionContext } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { JwtService } from '@nestjs/jwt';
import { FinesController } from '../../modules/fines/fines.controller.js';
import { LoansController } from '../../modules/loans/loans.controller.js';
import { RenewalsController } from '../../modules/renewals/renewals.controller.js';
import { ReservationsController } from '../../modules/reservations/reservations.controller.js';
import { ReturnsController } from '../../modules/returns/returns.controller.js';
import { ViolationsController } from '../../modules/violations/violations.controller.js';
import { LibrarianGuard } from './librarian.guard.js';
import { LoanAccessGuard } from './loan-access.guard.js';

const jwt = new JwtService({ secret: 'test-secret' });
const sign = (roles: string[], options = {}) =>
  `Bearer ${jwt.sign({ sub: '5', username: 'a', roles }, options)}`;

const http = (headers: Record<string, string>) => {
  const request: Record<string, any> = { headers };
  const context = {
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { request, context };
};

const rpc = (data: unknown) =>
  ({
    getType: () => 'rpc',
    switchToRpc: () => ({ getData: () => data }),
  }) as unknown as ExecutionContext;

describe('LibrarianGuard', () => {
  const guard = new LibrarianGuard(jwt);

  it.each(['ADMIN', 'STAFF'])('cho %s đi qua và gắn user', async (role) => {
    const { request, context } = http({ authorization: sign([role]) });
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user).toEqual({ sub: '5', username: 'a', roles: [role] });
  });

  it('từ chối khi không có token, kể cả khi gửi x-user-role', async () => {
    const { context } = http({ 'x-user-role': 'ADMIN' });
    await expect(guard.canActivate(context)).rejects.toMatchObject({ status: 401 });
  });

  it('từ chối token ký bằng khóa khác, alg none và token hết hạn', async () => {
    const b64 = (value: object) =>
      Buffer.from(JSON.stringify(value)).toString('base64url');
    const wrongKey = new JwtService({ secret: 'other' }).sign({
      sub: '5',
      roles: ['ADMIN'],
    });
    const tokens = [
      `Bearer ${wrongKey}`,
      `Bearer ${b64({ alg: 'none' })}.${b64({ sub: '5', roles: ['ADMIN'] })}.`,
      sign(['ADMIN'], { expiresIn: -1 }),
    ];
    for (const authorization of tokens) {
      const { context } = http({ authorization });
      await expect(guard.canActivate(context)).rejects.toMatchObject({ status: 401 });
    }
  });

  it('từ chối độc giả với mã 403', async () => {
    const { context } = http({ authorization: sign(['READER']) });
    await expect(guard.canActivate(context)).rejects.toMatchObject({ status: 403 });
  });

  it('kiểm tra token của lệnh TCP', async () => {
    await expect(guard.canActivate(rpc({}))).rejects.toThrow('Vui lòng đăng nhập.');
    await expect(
      guard.canActivate(rpc({ authorization: sign(['STAFF']) })),
    ).resolves.toBe(true);
  });
});

describe('LoanAccessGuard', () => {
  it('gắn authContext của thủ thư', async () => {
    const { request, context } = http({ authorization: sign(['STAFF']) });
    await new LoanAccessGuard(jwt).canActivate(context);
    expect(request.authContext).toEqual({
      roles: ['STAFF'],
      isStaff: true,
      readerId: null,
    });
  });
});

describe('Controller dành cho thủ thư', () => {
  it.each([
    [ReturnsController, LibrarianGuard],
    [ViolationsController, LibrarianGuard],
    [ReservationsController, LibrarianGuard],
    [RenewalsController, LibrarianGuard],
    [FinesController, LibrarianGuard],
    [LoansController, LoanAccessGuard],
  ])('%p có guard ở cấp class', (controller, guard) => {
    expect(Reflect.getMetadata(GUARDS_METADATA, controller)).toContain(guard);
  });
});
