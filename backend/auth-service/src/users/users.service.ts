import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Like, Repository } from 'typeorm';
import { Role } from '../roles/role.entity';
import { UserRole } from './user-role.entity';
import { User } from './user.entity';
import { CreateUserDto } from './create-user.dto';
import { UpdateUserDto } from './update-user.dto';
import { BadRequestException, ForbiddenException, ServiceUnavailableException as AccountServiceUnavailable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { AuditLog } from '../audit-logs/audit-log.entity';

type RemovalAction = 'DELETE' | 'LOCK';
type RemovalPolicy = { action: RemovalAction; message: string };

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(UserRole) private readonly userRoles: Repository<UserRole>,
  ) {}

  async registerReader(
    username: string,
    password: string,
    email: string,
  ): Promise<string> {
    const existing = await this.findByUsername(username);

    if (existing) {
      const roles = await this.getRoleNames(existing.userId);

      if (
        !existing.isActive ||
        roles.length !== 1 ||
        roles[0] !== 'READER' ||
        existing.email?.toLowerCase() !== email.toLowerCase() ||
        !(await bcrypt.compare(password, existing.passwordHash))
      ) {
        throw new ConflictException('Tên đăng nhập đã tồn tại.');
      }

      // Cho phép hoàn tất hồ sơ nếu lần đăng ký trước bị gián đoạn.
      return existing.userId;
    }

    const passwordHash = await bcrypt.hash(password, 12);

    try {
      return await this.users.manager.transaction(async manager => {
        const role = await manager.findOne(Role, {
          where: { roleName: 'READER' },
        });

        if (!role) {
          throw new NotFoundException('Chưa cấu hình quyền READER.');
        }

        const user = await manager.save(
          User,
          manager.create(User, {
            username,
            email,
            passwordHash,
            isActive: true,
          }),
        );

        await manager.save(
          UserRole,
          manager.create(UserRole, {
            userId: user.userId,
            roleId: role.roleId,
          }),
        );

        return user.userId;
      });
    } catch (error) {
      const e = error as {
        number?: number;
        driverError?: { number?: number };
      };

      if ([2601, 2627].includes(
        e.driverError?.number ?? e.number ?? 0
      )) {
        throw new ConflictException(
          'Tên đăng nhập đã tồn tại. Vui lòng thử lại.'
        );
      }

      throw error;
    }
  }

  async findById(id: string): Promise<User | null> {
    return this.users.findOne({ where: { userId: id } });
  }

  async findByUsername(username: string): Promise<User | null> {
    return this.users.createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.username = :username', { username })
      .getOne();
  }

  async getRoleNames(userId: string): Promise<string[]> {
    const rows = await this.userRoles.find({ where: { userId }, relations: { role: true } });
    return rows.map((row) => row.role.roleName);
  }

  async readerAccountOptions() {
    const rows = await this.userRoles.find({
      where: { user: { isActive: true } },
      relations: { user: true, role: true },
    });
    const accounts = new Map<string, {
      userId: string; username: string; email: string | null; roles: string[];
    }>();
    for (const row of rows) {
      if (!row.user || !row.role) continue;
      const key = String(row.userId);
      const account = accounts.get(key) ?? {
        userId: key, username: row.user.username,
        email: row.user.email, roles: [],
      };
      account.roles.push(row.role.roleName);
      accounts.set(key, account);
    }
    return { data: [...accounts.values()]
      .filter(a => a.roles.length === 1 && a.roles[0] === 'READER')
      .map(({ userId, username, email }) => ({ userId, username, email }))
      .sort((a, b) => a.username.localeCompare(b.username)) };
  }

  async list(page = 1, limit = 20, search?: string) {
    const where = search ? [{ username: Like(`%${search}%`) }, { email: Like(`%${search}%`) }] : {};
    const [items, total] = await this.users.findAndCount({
      where,
      select: { userId: true, username: true, email: true, isActive: true, createdAt: true, updatedAt: true },
      order: { userId: 'DESC' }, skip: (page - 1) * limit, take: limit,
    });
    return { data: items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async create(dto: CreateUserDto) {
    if (await this.users.findOne({ where: { username: dto.username } })) {
      throw new ConflictException('Username already exists');
    }
    const user = this.users.create({
      username: dto.username,
      email: dto.email ?? null,
      passwordHash: await bcrypt.hash(dto.password, 12),
      isActive: dto.isActive ?? true,
    });
    const saved = await this.users.save(user);
    if (dto.roles?.length) await this.assignRoles(saved.userId, dto.roles);
    return this.findPublicById(saved.userId);
  }

  async update(id: string, dto: UpdateUserDto) {
    const user = await this.users.findOne({ where: { userId: id } });
    if (!user) throw new NotFoundException('User not found');
    if (dto.username && dto.username !== user.username) {
      const duplicate = await this.users.findOne({ where: { username: dto.username } });
      if (duplicate) throw new ConflictException('Username already exists');
      user.username = dto.username;
    }
    if (dto.email !== undefined) user.email = dto.email;
    if (dto.isActive !== undefined) user.isActive = dto.isActive;
    if (dto.password) user.passwordHash = await bcrypt.hash(dto.password, 12);
    await this.users.save(user);
    return this.findPublicById(id);
  }

  private assertRemovableId(id: string, actorId: string) {
    if (!/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n) {
      throw new BadRequestException('ID tài khoản không hợp lệ.');
    }
    if (id === String(actorId)) throw new ForbiddenException('Không thể tự xóa hoặc khóa tài khoản đang đăng nhập.');
  }

  private async hasReaderProfile(id: string, auth?: string): Promise<boolean> {
    if (!auth?.startsWith('Bearer ')) throw new ForbiddenException('Vui lòng đăng nhập.');
    const base = (process.env.READER_SERVICE_URL || 'http://reader-service:3003/api/v1').replace(/\/+$/, '');
    try {
      const res = await fetch(base + '/readers/account-link/' + encodeURIComponent(id), {
        headers: { Authorization: auth }, signal: AbortSignal.timeout(5000), redirect: 'error',
      });
      if (!res.ok) throw new Error('Cannot verify linkage');
      const data = await res.json() as { linked?: boolean };
      if (typeof data.linked !== 'boolean') throw new Error('Invalid response');
      return data.linked;
    } catch {
      throw new AccountServiceUnavailable('Không kiểm tra được liên kết độc giả. Chưa thay đổi tài khoản.');
    }
  }

  private async determineRemoval(id: string, auth: string, manager: EntityManager): Promise<RemovalPolicy> {
    // Chỉ xóa khi chắc chắn chưa có hồ sơ, quyền hoặc nhật ký sử dụng.
    if (await this.hasReaderProfile(id, auth)) return {
      action: 'LOCK',
      message: 'Tài khoản đã liên kết hồ sơ độc giả. Chỉ khóa, không xóa lịch sử.',
    };
    const roles = await manager.count(UserRole, { where: { userId: id } });
    const logs = await manager.count(AuditLog, { where: { userId: id } });
    if (roles > 0 || logs > 0) return {
      action: 'LOCK',
      message: 'Tài khoản đã được cấp quyền hoặc có nhật ký sử dụng. Chỉ khóa để bảo toàn dữ liệu.',
    };
    return {
      action: 'DELETE',
      message: 'Tài khoản chưa liên kết, chưa được cấp quyền và chưa có nhật ký. Có thể xóa vĩnh viễn.',
    };
  }

  async removalPolicy(id: string, actorId: string, auth: string) {
    this.assertRemovableId(id, actorId);
    const user = await this.users.findOne({ where: { userId: id } });
    if (!user) throw new NotFoundException('Không tìm thấy tài khoản.');
    return this.determineRemoval(id, auth, this.users.manager);
  }

  async removeOrLock(id: string, actorId: string, auth: string, expected: string) {
    this.assertRemovableId(id, actorId);
    if (expected !== 'DELETE' && expected !== 'LOCK') {
      throw new BadRequestException('Cần xác nhận thao tác xóa hoặc khóa.');
    }
    return this.users.manager.transaction('SERIALIZABLE', async manager => {
      const user = await manager.findOne(User, { where: { userId: id }, lock: { mode: 'pessimistic_write' } });
      if (!user) throw new NotFoundException('Không tìm thấy tài khoản.');
      const policy = await this.determineRemoval(id, auth, manager);
      if (policy.action !== expected) {
        throw new ConflictException('Điều kiện tài khoản đã thay đổi. Vui lòng kiểm tra lại.');
      }
      if (policy.action === 'DELETE') {
        await manager.delete(User, { userId: id });
        return { action: 'DELETE', message: 'Đã xóa tài khoản.' };
      }
      await manager.update(User, { userId: id }, { isActive: false });
      return { action: 'LOCK', message: 'Đã khóa tài khoản. Có thể mở khóa lại.' };
    });
  }

  async findPublicById(id: string) {
    const user = await this.users.findOne({ where: { userId: id }, select: { userId: true, username: true, email: true, isActive: true, createdAt: true, updatedAt: true } });
    if (!user) throw new NotFoundException('User not found');
    return { ...user, roles: await this.getRoleNames(id) };
  }

  async assignRoles(userId: string, roleNames: string[]) {
    const user = await this.users.findOne({ where: { userId } });
    if (!user) throw new NotFoundException('User not found');
    const normalized = [...new Set(roleNames.map((name) => name.toUpperCase()))];
    const roles = await this.roles.findBy(normalized.map((roleName) => ({ roleName })));
    if (roles.length !== normalized.length) throw new NotFoundException('One or more roles do not exist');
    await this.userRoles.delete({ userId });
    if (roles.length) await this.userRoles.save(roles.map((role) => this.userRoles.create({ userId, roleId: role.roleId })));
    return this.findPublicById(userId);
  }
}
