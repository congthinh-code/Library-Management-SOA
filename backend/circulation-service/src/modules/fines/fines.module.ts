import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LibrarianGuard } from '../../common/guards/librarian.guard.js';
import { Fine } from './entities/fine.entity.js';
import { Violation } from './entities/violation.entity.js';
import { FinesController } from './fines.controller.js';
import { FinesService } from './fines.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Fine, Violation])],
  controllers: [FinesController],
  providers: [FinesService, LibrarianGuard],
  exports: [FinesService],
})
export class FinesModule {}