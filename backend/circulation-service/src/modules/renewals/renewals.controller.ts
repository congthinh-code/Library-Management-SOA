import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { LibrarianGuard } from '../../common/guards/librarian.guard.js';
import { ApproveRenewalDto } from './dto/approve-renewal.dto.js';
import { CreateRenewalDto } from './dto/create-renewal.dto.js';
import { QueryRenewalsDto } from './dto/query-renewals.dto.js';
import { RejectRenewalDto } from './dto/reject-renewal.dto.js';
import { RenewalsService } from './renewals.service.js';

@Controller('renewals')
export class RenewalsController {
  constructor(private readonly renewalsService: RenewalsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() dto: CreateRenewalDto,
    @Headers('authorization') authHeader?: string,
  ) {
    return this.renewalsService.createRenewalRequest(dto, authHeader);
  }

  @Get()
  async findAll(@Query() query: QueryRenewalsDto) {
    return this.renewalsService.findAll(query);
  }

  @Get('reader/:readerId')
  async findByReader(
    @Param('readerId', ParseIntPipe) readerId: number,
    @Query() query: QueryRenewalsDto,
  ) {
    return this.renewalsService.findByReader(readerId, query);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.renewalsService.findOne(id);
  }

  @Patch(':id/approve')
  @UseGuards(LibrarianGuard)
  async approve(
    @Param('id') id: string,
    @Body() dto: ApproveRenewalDto,
    @Req() req: any,
  ) {
    const tokenStaffId = req.user?.sub ?? req.user?.userId ?? req.user?.id;
    return this.renewalsService.approveRenewal(
      id,
      dto,
      tokenStaffId ? Number(tokenStaffId) : undefined,
    );
  }

  @Patch(':id/reject')
  @UseGuards(LibrarianGuard)
  async reject(
    @Param('id') id: string,
    @Body() dto: RejectRenewalDto,
    @Req() req: any,
  ) {
    const tokenStaffId = req.user?.sub ?? req.user?.userId ?? req.user?.id;
    return this.renewalsService.rejectRenewal(
      id,
      dto,
      tokenStaffId ? Number(tokenStaffId) : undefined,
    );
  }
}