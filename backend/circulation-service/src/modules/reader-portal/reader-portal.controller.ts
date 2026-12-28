import { BadRequestException, Body, Controller, ForbiddenException, Get, Headers, Param, Patch, Post, Query, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { IsDateString, IsNotEmpty, IsNumberString, IsOptional, IsString, MaxLength } from 'class-validator';
import { ReaderClientService } from '../../integration/reader-client.service.js';
import { LoansService } from '../loans/loans.service.js';
import { QueryLoansDto } from '../loans/dto/query-loans.dto.js';
import { RenewalsService } from '../renewals/renewals.service.js';
import { QueryRenewalsDto } from '../renewals/dto/query-renewals.dto.js';
import { ReservationsService } from '../reservations/reservations.service.js';
import { QueryReservationsDto } from '../reservations/dto/query-reservations.dto.js';
import { ViolationsService } from '../violations/violations.service.js';
import { QueryViolationsDto } from '../violations/dto/query-violations.dto.js';
import { FinesService } from '../fines/fines.service.js';
import { QueryFinesDto } from '../fines/dto/query-fines.dto.js';

class MyRenewalDto {
  @IsNotEmpty() @IsNumberString() loanDetailId: string;
  @IsNotEmpty() @IsDateString() requestedDueDate: string;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

class MyReservationDto {
  @IsNotEmpty() @IsNumberString() bookId: string;
}

class FulfillBorrowDto {
  @IsNotEmpty() @IsNumberString({ no_symbols: true }) bookCopyId: string;
}

class MyCancelDto {
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

// Mọi thao tác lấy readerId từ Reader Service /me, không tin readerId do client cung cấp.
@Controller('reader-portal')
export class ReaderPortalController {
  constructor(
    private readonly reader: ReaderClientService,
    private readonly loans: LoansService,
    private readonly renewals: RenewalsService,
    private readonly reservations: ReservationsService,
    private readonly violations: ViolationsService,
    private readonly fines: FinesService,
  ) {}

  @Get('loans')
  async listLoans(@Headers('authorization') auth: string, @Query() query: QueryLoansDto) {
    const me = await this.reader.getCurrentReader(auth);
    return this.loans.findAllLoans(
      { ...query, readerId: me.id },
      { roles: ['READER'], isStaff: false, readerId: me.id },
    );
  }

  @Get('renewals')
  async listRenewals(@Headers('authorization') auth: string, @Query() query: QueryRenewalsDto) {
    const me = await this.reader.getCurrentReader(auth);
    return this.renewals.findByReader(me.id, query);
  }

  @Post('renewals')
  async createRenewal(@Headers('authorization') auth: string, @Body() dto: MyRenewalDto) {
    const me = await this.reader.getCurrentReader(auth);
    return this.renewals.createRenewalRequest({ ...dto, readerId: me.id }, auth, me);
  }

  @Get('reservations')
  async listReservations(@Headers('authorization') auth: string, @Query() query: QueryReservationsDto) {
    const me = await this.reader.getCurrentReader(auth);
    return this.reservations.findByReader(me.id, query);
  }

  @Post('reservations')
  async createReservation(@Headers('authorization') auth: string, @Body() dto: MyReservationDto) {
    const me = await this.reader.getCurrentReader(auth);
    return this.reservations.createReservation({ ...dto, readerId: me.id }, auth, me);
  }

  @Post('borrow-requests')
  async requestBorrow(@Headers('authorization') auth: string, @Body() dto: MyReservationDto) {
    const me = await this.reader.getCurrentReader(auth);
    return this.reservations.createReservation(
      { bookId: dto.bookId, readerId: me.id, notes: 'Đăng ký mượn trực tuyến' },
      auth, me, 'BORROW_REQUEST',
    );
  }

  // Chỉ ADMIN/STAFF đã được Auth Service xác thực mới được giao sách.
  @Post('borrow-requests/:id/fulfill')
  async fulfillBorrow(@Headers('authorization') auth: string, @Param('id') id: string, @Body() dto: FulfillBorrowDto) {
    if (!/^[1-9]\d*$/.test(id) || !/^[1-9]\d*$/.test(dto.bookCopyId)) {
      throw new BadRequestException('Mã yêu cầu hoặc bản sao không hợp lệ.');
    }
    const staffId = await this.verifyStaff(auth);
    const { data: request } = await this.reservations.findOne(id);
    return this.loans.createLoan({
      readerId: request.readerId,
      reservationId: request.id,
      staffId,
      items: [{ bookCopyId: dto.bookCopyId }],
    }, undefined, auth, true);
  }

  private async verifyStaff(auth?: string): Promise<number> {
    if (!auth?.startsWith('Bearer ')) throw new UnauthorizedException('Vui lòng đăng nhập.');
    const base = (process.env.AUTH_SERVICE_URL || 'http://auth-service:3001/api/v1').replace(/\/+$/, '');
    let response: Response;
    try {
      response = await fetch(base + '/auth/me', {
        headers: { Authorization: auth }, signal: AbortSignal.timeout(4000), redirect: 'error',
      });
    } catch {
      throw new ServiceUnavailableException('Không kết nối được Auth Service.');
    }
    if (response.status === 401 || response.status === 404) throw new UnauthorizedException('Phiên đăng nhập không hợp lệ.');
    if (response.status === 403) throw new ForbiddenException('Chỉ quản trị viên hoặc thủ thư được xác nhận.');
    if (!response.ok) throw new ServiceUnavailableException('Không xác thực được tài khoản thủ thư.');
    let result: { data?: { userId?: string | number; roles?: string[]; isActive?: boolean } };
    try {
      result = await response.json() as typeof result;
    } catch {
      throw new ServiceUnavailableException('Auth Service trả dữ liệu không hợp lệ.');
    }
    const user = result?.data;
    if (!user?.isActive || !Array.isArray(user.roles) || !user.roles.some(role => role === 'ADMIN' || role === 'STAFF')) {
      throw new ForbiddenException('Chỉ quản trị viên hoặc thủ thư được xác nhận.');
    }
    const id = Number(user.userId);
    if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw new UnauthorizedException('Mã tài khoản không hợp lệ.');
    return id;
  }

  @Patch('reservations/:id/cancel')
  async cancelReservation(@Headers('authorization') auth: string, @Param('id') id: string, @Body() dto: MyCancelDto) {
    const me = await this.reader.getCurrentReader(auth);
    return this.reservations.cancelReservation(id, { ...dto, readerId: me.id }, auth);
  }

  @Get('violations')
  async listViolations(@Headers('authorization') auth: string, @Query() query: QueryViolationsDto) {
    const me = await this.reader.getCurrentReader(auth);
    return this.violations.findByReader(me.id, query);
  }

  @Get('fines')
  async listFines(@Headers('authorization') auth: string, @Query() query: QueryFinesDto) {
    const me = await this.reader.getCurrentReader(auth);
    return this.fines.findByReader(me.id, query);
  }
}
