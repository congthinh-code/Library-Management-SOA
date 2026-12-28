import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { LoginDto } from './login.dto';
import { RegisterDto } from './register.dto';
import {
  BadRequestException,
  ConflictException,
  ServiceUnavailableException
} from '@nestjs/common';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async register(dto: RegisterDto) {
    if (Buffer.byteLength(dto.password, 'utf8') > 72) {
      throw new BadRequestException('Mật khẩu vượt quá độ dài cho phép.');
    }

    const username = dto.username.trim();
    const email = dto.email.trim().toLowerCase();

    const userId = await this.usersService.registerReader(
      username,
      dto.password,
      email,
    );

    // Token nội bộ chỉ dùng để tạo hồ sơ đăng ký.
    const token = await this.jwtService.signAsync({
      sub: String(userId),
      username,
      roles: ['READER_REGISTRATION'],
    }, { expiresIn: '2m' });

    const baseUrl = (
      process.env.READER_SERVICE_URL ||
      'http://reader-service:3003/api/v1'
    ).replace(/\/+$/, '');

    let response: Response;

    try {
      response = await fetch(`${baseUrl}/readers/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        signal: AbortSignal.timeout(6000),
        redirect: 'error',
        body: JSON.stringify({
          fullName: dto.fullName.trim(),
          email,
          phone: dto.phone,
          readerType: dto.readerType,
        }),
      });
    } catch {
      throw new ServiceUnavailableException(
        'Chưa hoàn tất hồ sơ độc giả. Hãy đăng ký lại với cùng thông tin.'
      );
    }

    if (!response.ok) {
      throw new ServiceUnavailableException(
        'Chưa hoàn tất hồ sơ độc giả. Hãy đăng ký lại với cùng thông tin.'
      );
    }

    const result = await response.json() as { created?: boolean };

    if (!result.created) {
      throw new ConflictException(
        'Tài khoản đã có hồ sơ độc giả. Vui lòng đăng nhập.'
      );
    }

    return {
      message: 'Đăng ký thành công! Vui lòng đăng nhập.',
      data: { username },
    };
  }

  async login(dto: LoginDto, requestId?: string) {
    const user = await this.usersService.findByUsername(dto.username);
    if (!user || !user.isActive || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      await this.auditLogs.write(null, 'LOGIN_FAILED', 'auth', requestId, { username: dto.username });
      throw new UnauthorizedException('Invalid username or password');
    }
    const roles = await this.usersService.getRoleNames(user.userId);
    const accessToken = await this.jwtService.signAsync({ sub: user.userId, username: user.username, roles });
    await this.auditLogs.write(user.userId, 'LOGIN_SUCCESS', 'auth', requestId);
    return {
      data: {
        accessToken,
        tokenType: 'Bearer',
        user: { userId: user.userId, username: user.username, email: user.email, roles },
      },
      message: 'Login successful',
    };
  }

  async me(user: { userId: string }) {
    return { data: await this.usersService.findPublicById(user.userId), message: 'Success' };
  }

  async logout(user: { userId: string }, requestId?: string) {
    // Access tokens are stateless; the client must discard its token on logout.
    await this.auditLogs.write(user.userId, 'LOGOUT', 'auth', requestId);
    return { data: null, message: 'Logged out. Discard the access token on the client.' };
  }
}
