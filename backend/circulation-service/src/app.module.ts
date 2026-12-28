import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { getDatabaseConfig } from './config/database.config.js';
import { IntegrationModule } from './integration/integration.module.js';
import { FinesModule } from './modules/fines/fines.module.js';
import { LoansModule } from './modules/loans/loans.module.js';
import { RenewalsModule } from './modules/renewals/renewals.module.js';
import { ReservationsModule } from './modules/reservations/reservations.module.js';
import { ReturnsModule } from './modules/returns/returns.module.js';
import { ViolationsModule } from './modules/violations/violations.module.js';

import { ReaderPortalModule } from './modules/reader-portal/reader-portal.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) =>
        getDatabaseConfig(configService),
    }),
    IntegrationModule,
    LoansModule,
    ReturnsModule,
    RenewalsModule,
    ReservationsModule,
    ViolationsModule,
    FinesModule,
    ReaderPortalModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}