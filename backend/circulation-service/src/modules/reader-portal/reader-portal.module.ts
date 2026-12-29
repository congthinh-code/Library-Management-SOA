import { Module } from '@nestjs/common';
import { IntegrationModule } from '../../integration/integration.module.js';
import { LoansModule } from '../loans/loans.module.js';
import { RenewalsModule } from '../renewals/renewals.module.js';
import { ReservationsModule } from '../reservations/reservations.module.js';
import { ViolationsModule } from '../violations/violations.module.js';
import { FinesModule } from '../fines/fines.module.js';
import { ReaderPortalController } from './reader-portal.controller.js';

@Module({
  imports: [IntegrationModule, LoansModule, RenewalsModule, ReservationsModule, ViolationsModule, FinesModule],
  controllers: [ReaderPortalController],
})
export class ReaderPortalModule {}
