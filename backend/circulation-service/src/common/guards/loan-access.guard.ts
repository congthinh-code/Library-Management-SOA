import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

export interface AuthContext {
  roles: string[];
  isStaff: boolean;
  readerId: number | null;
}

@Injectable()
export class LoanAccessGuard implements CanActivate {
  private readonly staffRoles = ['LIBRARIAN', 'ADMIN', 'STAFF'];

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const extractedRoles = new Set<string>();
    let resolvedReaderId: number | null = null;

    // 1. Đọc thông tin từ Header nội bộ (API Gateway / Postman test)
    const headerRole = request.headers['x-user-role'];
    if (typeof headerRole === 'string' && headerRole.trim()) {
      headerRole
        .split(',')
        .map((r) => r.trim().toUpperCase())
        .forEach((r) => extractedRoles.add(r));
    }

    const headerReaderId =
      request.headers['x-reader-id'] ?? request.headers['x-user-id'];
    if (headerReaderId !== undefined && !Number.isNaN(Number(headerReaderId))) {
      resolvedReaderId = Number(headerReaderId);
    }

    // 2. Giải mã JWT Bearer token nếu có
    const authHeader = request.headers['authorization'];
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const payload = this.decodeJwtPayload(token);
      if (payload) {
        if (typeof payload.role === 'string') {
          extractedRoles.add(payload.role.toUpperCase());
        }
        if (Array.isArray(payload.roles)) {
          payload.roles.forEach((r: unknown) => {
            if (typeof r === 'string') {
              extractedRoles.add(r.toUpperCase());
            }
          });
        }
        const tokenReaderCandidate =
          payload.readerId ?? payload.reader_id ?? payload.sub ?? payload.id;
        if (
          resolvedReaderId === null &&
          tokenReaderCandidate !== undefined &&
          !Number.isNaN(Number(tokenReaderCandidate))
        ) {
          resolvedReaderId = Number(tokenReaderCandidate);
        }
      }
    }

    const roles = Array.from(extractedRoles);
    const isStaff = roles.some((role) => this.staffRoles.includes(role));

    // Yêu cầu người gọi phải có danh tính hợp lệ (Staff hoặc Reader)
    if (!isStaff && resolvedReaderId === null) {
      throw new ForbiddenException(
        'Không xác định được quyền truy cập. Vui lòng cung cấp token hợp lệ hoặc header x-user-role / x-reader-id.',
      );
    }

    // Nếu gọi thẳng vào route /loans/reader/:readerId mà không phải Staff -> kiểm tra trùng khớp readerId
    const paramReaderId = request.params?.readerId;
    if (!isStaff && paramReaderId !== undefined) {
      if (Number(paramReaderId) !== Number(resolvedReaderId)) {
        throw new ForbiddenException(
          `Độc giả (ID: ${resolvedReaderId}) không có quyền xem lịch sử mượn sách của độc giả khác (ID: ${paramReaderId}).`,
        );
      }
    }

    request.authContext = {
      roles,
      isStaff,
      readerId: resolvedReaderId,
    } satisfies AuthContext;

    return true;
  }

  private decodeJwtPayload(token: string): Record<string, any> | null {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) {
        return null;
      }
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const jsonStr = Buffer.from(base64, 'base64').toString('utf8');
      return JSON.parse(jsonStr);
    } catch {
      return null;
    }
  }
}