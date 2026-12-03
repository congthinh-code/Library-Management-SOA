
import { Controller, Get } from '@nestjs/common';
import { ReportsService } from './reports.service';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('overview')
  getOverview() {
    return this.reportsService.getOverview();
  }

  @Get('books')
  getBooks() {
    return this.reportsService.getBooks();
  }

  @Get('readers')
  getReaders() {
    return this.reportsService.getReaders();
  }

  @Get('loans')
  getLoans() {
    return this.reportsService.getLoans();
  }

  @Get('overdue')
  getOverdue() {
    return this.reportsService.getOverdue();
  }

  @Get('violations')
  getViolations() {
    return this.reportsService.getViolations();
  }

  @Get('fines')
  getFines() {
    return this.reportsService.getFines();
  }

  @Get('inventory')
  getInventory() {
    return this.reportsService.getInventory();
  }
}
