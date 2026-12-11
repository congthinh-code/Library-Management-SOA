import {
  Body,
  Controller,
  Get,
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
import { CreateFineDto } from './dto/create-fine.dto.js';
import { QueryFinesDto } from './dto/query-fines.dto.js';
import { UpdateFinePaymentDto } from './dto/update-fine-payment.dto.js';
import { FinesService } from './fines.service.js';

@Controller('fines')
export class FinesController {
  constructor(private readonly finesService: FinesService) {}

  @Post()
  @UseGuards(LibrarianGuard)
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateFineDto, @Req() req: any) {
    const tokenStaffId = req.user?.sub ?? req.user?.userId ?? req.user?.id;
    return this.finesService.createFine(
      dto,
      tokenStaffId ? Number(tokenStaffId) : undefined,
    );
  }

  @Get()
  async findAll(@Query() query: QueryFinesDto) {
    return this.finesService.findAll(query);
  }

  @Get('unpaid')
  async findUnpaid(@Query() query: QueryFinesDto) {
    return this.finesService.findUnpaid(query);
  }

  @Get('reader/:readerId')
  async findByReader(
    @Param('readerId', ParseIntPipe) readerId: number,
    @Query() query: QueryFinesDto,
  ) {
    return this.finesService.findByReader(readerId, query);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.finesService.findOne(id);
  }

  @Patch(':id/payment')
  @UseGuards(LibrarianGuard)
  async updatePayment(
    @Param('id') id: string,
    @Body() dto: UpdateFinePaymentDto,
    @Req() req: any,
  ) {
    const tokenStaffId = req.user?.sub ?? req.user?.userId ?? req.user?.id;
    return this.finesService.updatePayment(
      id,
      dto,
      tokenStaffId ? Number(tokenStaffId) : undefined,
    );
  }
}