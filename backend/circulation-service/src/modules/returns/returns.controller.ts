import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { LibrarianGuard } from '../../common/guards/librarian.guard.js';
import { CreateReturnDto } from './dto/create-return.dto.js';
import { QueryReturnsDto } from './dto/query-returns.dto.js';
import { ReturnsService } from './returns.service.js';

@Controller('returns')
@UseGuards(LibrarianGuard)
export class ReturnsController {
  constructor(private readonly returnsService: ReturnsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createReturn(
    @Body() dto: CreateReturnDto,
    @Headers('authorization') authHeader?: string,
  ) {
    return this.returnsService.returnBooks(dto, authHeader);
  }

  @Get()
  async findAll(@Query() query: QueryReturnsDto) {
    return this.returnsService.findAllReturns(query);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.returnsService.findOneReturn(id);
  }
}