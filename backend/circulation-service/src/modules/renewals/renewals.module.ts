import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LibrarianGuard } from '../../common/guards/librarian.guard.js';
import { ReservationsModule } from '../reservations/reservations.module.js';
import { IntegrationModule } from '../../integration/integration.module.js';
import { Fine } from '../fines/entities/fine.entity.js';
import { LoanDetail } from '../loans/entities/loan-detail.entity.js';
import { Loan } from '../loans/entities/loan.entity.js';
import { RenewalRequest } from './entities/renewal-request.entity.js';
import { RenewalsController } from './renewals.controller.js';
import { RenewalsService } from './renewals.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      RenewalRequest,
      LoanDetail,
      Loan,
      Fine,
    ]),
    IntegrationModule,
    ReservationsModule,
  ],
  controllers: [RenewalsController],
  providers: [RenewalsService, LibrarianGuard],
  exports: [RenewalsService],
})
export class RenewalsModule {}