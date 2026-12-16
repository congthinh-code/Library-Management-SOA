import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HttpModule } from '@nestjs/axios';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { CirculationController } from './controller/circulation.controller';
import { CirculationProxyService } from './service/circulation-proxy.service';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), HttpModule],
  controllers: [AppController, CirculationController],
  providers: [AppService, CirculationProxyService],
})
export class AppModule {}
