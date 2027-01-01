import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReservationsModule } from '../reservations/reservations.module.js';
import { IntegrationModule } from '../../integration/integration.module.js';
import { Fine } from '../fines/entities/fine.entity.js';
import { Violation } from '../fines/entities/violation.entity.js';
import { LoanDetail } from '../loans/entities/loan-detail.entity.js';
import { Loan } from '../loans/entities/loan.entity.js';
import { ReturnsController } from './returns.controller.js';
import { ReturnsService } from './returns.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Loan, LoanDetail, Violation, Fine]),
    IntegrationModule,
    ReservationsModule,
  ],
  controllers: [ReturnsController],
  providers: [ReturnsService],
  exports: [ReturnsService],
})
export class ReturnsModule {}