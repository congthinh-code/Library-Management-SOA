import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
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
    ScheduleModule.forRoot(),
    // Cùng JWT_SECRET với Auth Service. Thiếu biến này thì service không khởi động.
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const secret = configService.get<string>('JWT_SECRET')?.trim();
        if (!secret) {
          throw new Error(
            'Thiếu JWT_SECRET. Hãy đặt cùng giá trị với Auth Service trong file .env.',
          );
        }
        return { secret };
      },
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