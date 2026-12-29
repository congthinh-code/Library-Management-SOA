import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Like, Repository } from 'typeorm';
import { CreateReaderDto } from './create-reader.dto';
import { QueryReaderDto } from './query-reader.dto';
import { CardStatus, Reader, ReaderType } from './reader.entity';
import { BadRequestException } from '@nestjs/common';
import { UpdateReaderDto } from './update-reader.dto';
import { BadRequestException as ManagedBadRequest, ServiceUnavailableException } from '@nestjs/common';
import { ReaderType as ManagedReaderType } from './reader.entity';
import { UnauthorizedException } from '@nestjs/common';

type ReaderAccountOption = {
  userId: string; username: string; email: string | null;
};

@Injectable()
export class ReadersService {
  constructor(@InjectRepository(Reader) private readonly repo: Repository<Reader>) {}

  async create(dto: CreateReaderDto): Promise<Reader> {
    const exists = await this.repo.findOne({ where: { readerCode: dto.readerCode } });
    if (exists) throw new ConflictException('Reader code already exists');
    return this.repo.save(this.repo.create({
      ...dto,
      email: dto.email ?? null,
      phone: dto.phone ?? null,
      userId: dto.userId ?? null,
      cardStatus: CardStatus.ACTIVE,
    }));
  }

  async registerProfile(userId: number, body: unknown) {
    if (!Number.isInteger(userId) || userId < 1 || userId > 2147483647) {
      throw new BadRequestException('Tài khoản không hợp lệ.');
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new BadRequestException('Thông tin đăng ký không hợp lệ.');
    }

    const data = body as Record<string, unknown>;

    if (Object.keys(data).some(key =>
      !['fullName', 'email', 'phone', 'readerType'].includes(key)
    )) {
      throw new BadRequestException('Dữ liệu không hợp lệ.');
    }

    const fullName = typeof data.fullName === 'string'
      ? data.fullName.trim() : '';

    const email = typeof data.email === 'string'
      ? data.email.trim() : '';

    const phone = data.phone;

    if (
      !fullName || fullName.length > 150 ||
      !email || email.length > 150 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      (phone !== undefined &&
        (typeof phone !== 'string' || !/^\+?[0-9]{9,15}$/.test(phone))) ||
      (data.readerType !== ReaderType.STUDENT &&
       data.readerType !== ReaderType.LECTURER)
    ) {
      throw new BadRequestException('Thông tin độc giả không hợp lệ.');
    }

    const existing = await this.repo.findOne({
      where: { userId },
    });

    if (existing) {
      return { created: false };
    }

    try {
      await this.create({
        readerCode: `DG-${userId}`,
        fullName,
        email,
        phone: typeof phone === 'string' ? phone : undefined,
        readerType: data.readerType as ReaderType,
        userId,
      });

      return { created: true };
    } catch (error) {
      const registered = await this.repo.findOne({
        where: { userId },
      });

      if (registered) {
        return { created: false };
      }

      throw error;
    }
  }

  async findAll(query: QueryReaderDto) {
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
    const base: FindOptionsWhere<Reader> = {};
    if (query.cardStatus) base.cardStatus = query.cardStatus;
    const search = query.search?.trim();
    const where: FindOptionsWhere<Reader>[] = search
      ? [
          { ...base, readerCode: Like(`%${search}%`) },
          { ...base, fullName: Like(`%${search}%`) },
          { ...base, email: Like(`%${search}%`) },
        ]
      : [base];
    const [data, total] = await this.repo.findAndCount({
      where, order: { readerId: 'DESC' }, skip: (page - 1) * limit, take: limit,
    });
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: number): Promise<Reader> {
    const reader = await this.repo.findOne({ where: { readerId: id } });
    if (!reader) throw new NotFoundException('Reader not found');
    return reader;
  }

  async findByUserId(userId: number): Promise<Reader> {
    const reader = await this.repo.findOne({ where: { userId } });
    if (!reader) throw new NotFoundException('Reader profile not found');
    return reader;
  }

  async update(id: number, dto: UpdateReaderDto): Promise<Reader> {
    const reader = await this.findOne(id);
    if (dto.readerCode && dto.readerCode !== reader.readerCode) {
      const exists = await this.repo.findOne({ where: { readerCode: dto.readerCode } });
      if (exists) throw new ConflictException('Reader code already exists');
    }
    Object.assign(reader, dto);
    return this.repo.save(reader);
  }

  private async fetchReaderAccounts(auth?: string): Promise<ReaderAccountOption[]> {
    if (!auth?.startsWith('Bearer ')) {
      throw new ManagedBadRequest('Vui lòng đăng nhập.');
    }
    const base = (process.env.AUTH_SERVICE_URL || 'http://auth-service:3001/api/v1').replace(/\/+$/, '');
    try {
      const response = await fetch(base + '/auth/reader-accounts', {
        headers: { Authorization: auth },
        signal: AbortSignal.timeout(5000),
        redirect: 'error',
      });
      if (!response.ok) throw new Error('Auth unavailable');
      const payload = await response.json() as { data?: ReaderAccountOption[] };
      if (!Array.isArray(payload.data)) throw new Error('Invalid accounts');
      return payload.data;
    } catch {
      throw new ServiceUnavailableException('Không tải được danh sách tài khoản từ Auth Service.');
    }
  }

  async accountLink(userId: string) {
    if (!/^[1-9]\d{0,18}$/.test(userId)) throw new ManagedBadRequest('ID tài khoản không hợp lệ.');
    const id = BigInt(userId);
    if (id > 2147483647n) return { linked: false }; // reader.user_id là SQL INT
    return { linked: (await this.repo.count({ where: { userId: Number(id) } })) > 0 };
  }

  // Reader Portal gọi /readers/me: xác thực trạng thái hiện tại ở Auth,
  // để token cũ không tiếp tục thao tác Reader Portal sau khi tài khoản bị khóa.
  async verifyCurrentReaderAccount(userId: number, auth?: string) {
    if (!auth?.startsWith('Bearer ')) throw new UnauthorizedException('Vui lòng đăng nhập.');
    const base = (process.env.AUTH_SERVICE_URL || 'http://auth-service:3001/api/v1').replace(/\/+$/, '');
    let response: Response;
    try {
      response = await fetch(base + '/auth/me', {
        headers: { Authorization: auth }, signal: AbortSignal.timeout(4000), redirect: 'error',
      });
    } catch {
      throw new ServiceUnavailableException('Không xác thực được phiên đăng nhập.');
    }
    if (response.status === 401 || response.status === 403 || response.status === 404) {
      throw new UnauthorizedException('Tài khoản đã khóa hoặc phiên đăng nhập không hợp lệ.');
    }
    if (!response.ok) throw new ServiceUnavailableException('Auth Service không khả dụng.');
    const result = await response.json() as { data?: { userId?: string | number; isActive?: boolean; roles?: string[] } };
    if (!result.data?.isActive || String(result.data.userId) !== String(userId) ||
      !result.data.roles?.includes('READER')) {
      throw new UnauthorizedException('Tài khoản độc giả không còn hoạt động.');
    }
  }

  async accountOptions(auth?: string) {
    const [accounts, profiles] = await Promise.all([
      this.fetchReaderAccounts(auth),
      this.repo.find({ select: { readerId: true, userId: true } }),
    ]);
    const linked = new Map(profiles.filter(p => p.userId != null)
      .map(p => [String(p.userId), p.readerId]));
    return { data: accounts.map(a => ({
      ...a, linkedReaderId: linked.get(String(a.userId)) ?? null,
    })) };
  }

  private managedFields(body: unknown) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new ManagedBadRequest('Thông tin độc giả không hợp lệ.');
    }
    const d = body as Record<string, unknown>;
    const fullName = typeof d.fullName === 'string' ? d.fullName.trim() : '';
    const email = typeof d.email === 'string' ? d.email.trim() : '';
    const phone = typeof d.phone === 'string' ? d.phone.trim() : '';
    if (!fullName || fullName.length > 150 ||
      (email && (email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) ||
      (phone && !/^\+?[0-9]{9,15}$/.test(phone)) ||
      (d.readerType !== ManagedReaderType.STUDENT && d.readerType !== ManagedReaderType.LECTURER) ||
      !Object.values(CardStatus).includes(d.cardStatus as CardStatus)) {
      throw new ManagedBadRequest('Vui lòng kiểm tra họ tên, email, điện thoại, đối tượng và trạng thái thẻ.');
    }
    const userId = d.userId == null || d.userId === '' ? null : Number(d.userId);
    if (userId !== null && (!Number.isSafeInteger(userId) || userId < 1 || userId > 2147483647)) {
      throw new ManagedBadRequest('Tài khoản không hợp lệ.');
    }
    return {
      fullName, email: email || null, phone: phone || null,
      readerType: d.readerType as ManagedReaderType,
      cardStatus: d.cardStatus as CardStatus, userId,
    };
  }

  private async verifyLinkableAccount(userId: number, auth?: string) {
    const accounts = await this.fetchReaderAccounts(auth);
    if (!accounts.some(a => String(a.userId) === String(userId))) {
      throw new ManagedBadRequest('Chỉ được liên kết tài khoản READER đang hoạt động.');
    }
  }

  async createLinked(body: unknown, auth?: string) {
    const data = this.managedFields(body);
    const userId = data.userId;
    if (userId === null) throw new ManagedBadRequest('Vui lòng chọn tài khoản độc giả.');
    await this.verifyLinkableAccount(userId, auth);

    return this.repo.manager.transaction('SERIALIZABLE', async manager => {
      const repo = manager.getRepository(Reader);
      if (await repo.findOne({ where: { userId } })) {
        throw new ConflictException('Tài khoản này đã liên kết với hồ sơ độc giả.');
      }
      const readerCode = `DG-${userId}`;
      if (await repo.findOne({ where: { readerCode } })) {
        throw new ConflictException('Mã độc giả đã tồn tại. Vui lòng liên hệ quản trị viên.');
      }
      return repo.save(repo.create({ ...data, readerCode }));
    });
  }

  async updateManaged(id: number, body: unknown, auth?: string) {
    const data = this.managedFields(body);
    const current = await this.findOne(id);
    if (current.userId != null && Number(current.userId) !== data.userId) {
      throw new ManagedBadRequest('Không được đổi tài khoản đã liên kết với hồ sơ độc giả.');
    }
    if (current.userId == null && data.userId !== null) {
      await this.verifyLinkableAccount(data.userId, auth);
    }

    return this.repo.manager.transaction('SERIALIZABLE', async manager => {
      const repo = manager.getRepository(Reader);
      const latest = await repo.findOne({ where: { readerId: id } });
      if (!latest) throw new NotFoundException('Không tìm thấy độc giả.');
      if (latest.userId != null && Number(latest.userId) !== data.userId) {
        throw new ConflictException('Hồ sơ vừa được liên kết. Hãy làm mới.');
      }
      if (data.userId !== null) {
        const other = await repo.findOne({ where: { userId: data.userId } });
        if (other && other.readerId !== id) {
          throw new ConflictException('Tài khoản này đã liên kết với hồ sơ độc giả.');
        }
      }
      Object.assign(latest, data);
      return repo.save(latest);
    });
  }

  async updateCardStatus(id: number, status: CardStatus): Promise<Reader> {
    const reader = await this.findOne(id);
    reader.cardStatus = status;
    return this.repo.save(reader);
  }
}
