import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IntegrationModule } from '../../integration/integration.module.js';
import { Violation } from '../fines/entities/violation.entity.js';
import { LoanDetail } from '../loans/entities/loan-detail.entity.js';
import { Loan } from '../loans/entities/loan.entity.js';
import { ViolationsController } from './violations.controller.js';
import { ViolationsService } from './violations.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Violation, Loan, LoanDetail]),
    IntegrationModule,
  ],
  controllers: [ViolationsController],
  providers: [ViolationsService],
  exports: [ViolationsService],
})
export class ViolationsModule {}