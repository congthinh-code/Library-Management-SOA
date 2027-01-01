import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IntegrationModule } from '../../integration/integration.module.js';
import { Fine } from '../fines/entities/fine.entity.js';
import { LoanDetail } from '../loans/entities/loan-detail.entity.js';
import { Reservation } from './entities/reservation.entity.js';
import { ReservationsController } from './reservations.controller.js';
import { ReservationQueueService } from './reservation-queue.service.js';
import { ReservationSweeperService } from './reservation-sweeper.service.js';
import { ReservationsService } from './reservations.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Reservation, LoanDetail, Fine]),
    IntegrationModule,
  ],
  controllers: [ReservationsController],
  providers: [ReservationsService, ReservationQueueService, ReservationSweeperService],
  exports: [ReservationsService, ReservationQueueService],
})
export class ReservationsModule {}