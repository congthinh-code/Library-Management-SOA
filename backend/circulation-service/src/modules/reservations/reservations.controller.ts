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
  UseGuards,
} from '@nestjs/common';
import { LibrarianGuard } from '../../common/guards/librarian.guard.js';
import { CancelReservationDto } from './dto/cancel-reservation.dto.js';
import { CreateReservationDto } from './dto/create-reservation.dto.js';
import { QueryReservationsDto } from './dto/query-reservations.dto.js';
import { ReservationsService } from './reservations.service.js';

@Controller('reservations')
@UseGuards(LibrarianGuard)
export class ReservationsController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() dto: CreateReservationDto,
    @Headers('authorization') authHeader?: string,
  ) {
    return this.reservationsService.createReservation(dto, authHeader);
  }

  @Get()
  async findAll(@Query() query: QueryReservationsDto) {
    return this.reservationsService.findAll(query);
  }

  @Get('reader/:readerId')
  async findByReader(
    @Param('readerId', ParseIntPipe) readerId: number,
    @Query() query: QueryReservationsDto,
  ) {
    return this.reservationsService.findByReader(readerId, query);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.reservationsService.findOne(id);
  }

  @Patch(':id/cancel')
  async cancel(
    @Param('id') id: string,
    @Body() dto: CancelReservationDto,
    @Headers('authorization') authHeader?: string,
  ) {
    return this.reservationsService.cancelReservation(id, dto, authHeader);
  }
}