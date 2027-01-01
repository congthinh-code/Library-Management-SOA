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
import { CreateViolationDto } from './dto/create-violation.dto.js';
import { QueryViolationsDto } from './dto/query-violations.dto.js';
import { UpdateViolationDto } from './dto/update-violation.dto.js';
import { ViolationsService } from './violations.service.js';

@Controller('violations')
@UseGuards(LibrarianGuard)
export class ViolationsController {
  constructor(private readonly violationsService: ViolationsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() dto: CreateViolationDto,
    @Headers('authorization') authHeader?: string,
  ) {
    return this.violationsService.createViolation(dto, authHeader);
  }

  @Get()
  async findAll(@Query() query: QueryViolationsDto) {
    return this.violationsService.findAll(query);
  }

  @Get('reader/:readerId')
  async findByReader(
    @Param('readerId', ParseIntPipe) readerId: number,
    @Query() query: QueryViolationsDto,
  ) {
    return this.violationsService.findByReader(readerId, query);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.violationsService.findOne(id);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateViolationDto,
    @Req() req: any,
  ) {
    return this.violationsService.updateViolation(
      id,
      dto,
      Number(req.user.sub),
    );
  }
}