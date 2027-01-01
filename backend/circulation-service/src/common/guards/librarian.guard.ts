import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { RpcException } from '@nestjs/microservices';

/** Payload do Auth Service ký khi đăng nhập. */
export interface AuthenticatedUser {
  sub: string;
  username?: string;
  roles: string[];
}

const STAFF_ROLES = ['LIBRARIAN', 'ADMIN', 'STAFF'];

/**
 * Chỉ cho thủ thư và quản trị viên đi qua.
 * Danh tính và vai trò chỉ lấy từ JWT đã xác minh chữ ký và hạn dùng,
 * không đọc từ header x-user-role / x-user-id vì client tự đặt được.
 */
@Injectable()
export class LibrarianGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Lệnh TCP (create_loan) mang token trong payload.authorization.
    if (context.getType() === 'rpc') {
      const payload = context.switchToRpc().getData();
      try {
        await this.verifyStaff(payload?.authorization);
      } catch (error) {
        throw new RpcException((error as Error).message);
      }
      return true;
    }

    const request = context.switchToHttp().getRequest();
    request.user = await this.verifyStaff(request.headers.authorization);
    return true;
  }

  private async verifyStaff(authHeader: unknown): Promise<AuthenticatedUser> {
    const token =
      typeof authHeader === 'string'
        ? /^Bearer +(\S+)$/i.exec(authHeader)?.[1]
        : undefined;
    if (!token) {
      throw new UnauthorizedException('Vui lòng đăng nhập.');
    }

    let payload: Record<string, unknown>;
    try {
      payload = await this.jwtService.verifyAsync(token, {
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedException(
        'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
      );
    }

    const userId = Number(payload.sub);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new UnauthorizedException('Mã tài khoản trong token không hợp lệ.');
    }

    const roles = Array.isArray(payload.roles)
      ? payload.roles
          .filter((role): role is string => typeof role === 'string')
          .map((role) => role.toUpperCase())
      : [];
    if (!roles.some((role) => STAFF_ROLES.includes(role))) {
      throw new ForbiddenException(
        'Chỉ thủ thư hoặc quản trị viên được thực hiện thao tác này.',
      );
    }

    return {
      sub: String(userId),
      username:
        typeof payload.username === 'string' ? payload.username : undefined,
      roles,
    };
  }
}
