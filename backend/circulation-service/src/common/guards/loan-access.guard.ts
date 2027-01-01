import { ExecutionContext, Injectable } from '@nestjs/common';
import { LibrarianGuard } from './librarian.guard.js';

export interface AuthContext {
  roles: string[];
  isStaff: boolean;
  readerId: number | null;
}

/**
 * Bảo vệ các API /loans và gắn authContext cho LoansService.
 * Độc giả xem phiếu mượn của mình qua /reader-portal/loans, vì mã tài khoản
 * trong JWT không phải là mã độc giả.
 */
@Injectable()
export class LoanAccessGuard extends LibrarianGuard {
  override async canActivate(context: ExecutionContext): Promise<boolean> {
    await super.canActivate(context);

    if (context.getType() === 'http') {
      const request = context.switchToHttp().getRequest();
      request.authContext = {
        roles: request.user.roles,
        isStaff: true,
        readerId: null,
      } satisfies AuthContext;
    }

    return true;
  }
}
