import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { CatalogClientService } from './catalog-client.service';
import { ReaderClientService } from './reader-client.service';
import { CirculationClientService } from './circulation-client.service';

@Module({
  imports: [
    HttpModule.register({
      timeout: 5000,
      maxRedirects: 5,
    }),
  ],
  controllers: [ReportsController],
  providers: [
    ReportsService,
    CatalogClientService,
    ReaderClientService,
    CirculationClientService,
  ],
})
export class ReportsModule {}
