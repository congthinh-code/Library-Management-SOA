import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

@Injectable()
export class LibrarianGuard implements CanActivate {
  private readonly allowedRoles = ['LIBRARIAN', 'ADMIN', 'STAFF'];

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const extractedRoles = new Set<string>();

    // 1. Lấy role từ header x-user-role (nếu gọi qua API Gateway)
    const headerRole = request.headers['x-user-role'];
    if (typeof headerRole === 'string' && headerRole.trim()) {
      headerRole
        .split(',')
        .map((r) => r.trim().toUpperCase())
        .forEach((r) => extractedRoles.add(r));
    }

    // 2. Giải mã payload từ JWT Bearer token (nếu client gửi trực tiếp token)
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
        // Gắn thông tin user vào request để controller/service có thể tái sử dụng
        request.user = payload;
      }
    }

    const hasPermission = Array.from(extractedRoles).some((role) =>
      this.allowedRoles.includes(role),
    );

    if (!hasPermission) {
      throw new ForbiddenException(
        'Bạn không có quyền thực hiện thao tác này. Chỉ thủ thư (LIBRARIAN) hoặc quản trị viên (ADMIN) mới được phê duyệt/từ chối yêu cầu gia hạn.',
      );
    }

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