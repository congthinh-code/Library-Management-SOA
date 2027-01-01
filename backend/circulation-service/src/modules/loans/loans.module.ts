import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LoanAccessGuard } from '../../common/guards/loan-access.guard.js';
import { ReservationsModule } from '../reservations/reservations.module.js';
import { IntegrationModule } from '../../integration/integration.module.js';
import { Fine } from '../fines/entities/fine.entity.js';
import { Violation } from '../fines/entities/violation.entity.js';
import { RenewalRequest } from '../renewals/entities/renewal-request.entity.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import { LoanDetail } from './entities/loan-detail.entity.js';
import { Loan } from './entities/loan.entity.js';
import { LoansController } from './loans.controller.js';
import { LoansService } from './loans.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Loan,
      LoanDetail,
      Fine,
      Reservation,
      Violation,
      RenewalRequest,
    ]),
    IntegrationModule,
    ReservationsModule,
  ],
  controllers: [LoansController],
  providers: [LoansService, LoanAccessGuard],
  exports: [LoansService],
})
export class LoansModule {}