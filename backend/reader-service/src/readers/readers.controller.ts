import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { Request } from 'express';

import { CreateReaderDto } from './create-reader.dto';
import { QueryReaderDto } from './query-reader.dto';
import { ReadersService } from './readers.service';
import { UpdateCardStatusDto } from './update-card-status.dto';
import { UpdateReaderDto } from './update-reader.dto';

import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';

interface AuthenticatedRequest extends Request {
  user: {
    userId: number;
    username: string;
    roles: string[];
  };
}

@Controller('readers')
export class ReadersController {
  constructor(private readonly service: ReadersService) {}

  // ADMIN và STAFF: Xem danh sách độc giả
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  findAll(@Query() query: QueryReaderDto) {
    return this.service.findAll(query);
  }

  // READER: Lấy hồ sơ của chính tài khoản đang đăng nhập
  @Get('me')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('READER')
  async findMe(@Req() req: AuthenticatedRequest) {
    await this.service.verifyCurrentReaderAccount(req.user.userId, req.headers.authorization);
    return this.service.findByUserId(req.user.userId);
  }

  @Get('account-link/:userId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  accountLink(@Param('userId') userId: string) {
    return this.service.accountLink(userId);
  }

  @Get('account-options')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  accountOptions(@Req() req: AuthenticatedRequest) {
    return this.service.accountOptions(req.headers.authorization);
  }

  @Post('link-account')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  createLinked(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    return this.service.createLinked(body, req.headers.authorization);
  }

  @Patch(':id/managed')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  updateManaged(@Req() req: AuthenticatedRequest, @Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.service.updateManaged(id, body, req.headers.authorization);
  }

  // ADMIN và STAFF: Xem chi tiết độc giả
  @Get(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.service.findOne(id);
  }

  @Post('register')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('READER_REGISTRATION')
  register(
    @Req() req: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    return this.service.registerProfile(req.user.userId, body);
  }

  // ADMIN và STAFF: Thêm độc giả
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  create(@Body() dto: CreateReaderDto) {
    return this.service.create(dto);
  }

  // ADMIN và STAFF: Chỉnh sửa thông tin độc giả
  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateReaderDto,
  ) {
    return this.service.update(id, dto);
  }

  // ADMIN và STAFF: Cập nhật trạng thái thẻ
  @Patch(':id/card-status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  updateCardStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCardStatusDto,
  ) {
    return this.service.updateCardStatus(id, dto.cardStatus);
  }
}
