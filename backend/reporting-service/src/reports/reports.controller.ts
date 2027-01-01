
import { Controller, Get, Headers } from '@nestjs/common';
import { ReportsService } from './reports.service';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('overview')
  getOverview(@Headers('authorization') authHeader?: string) {
    return this.reportsService.getOverview(authHeader);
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
  getLoans(@Headers('authorization') authHeader?: string) {
    return this.reportsService.getLoans(authHeader);
  }

  @Get('overdue')
  getOverdue(@Headers('authorization') authHeader?: string) {
    return this.reportsService.getOverdue(authHeader);
  }

  @Get('violations')
  getViolations(@Headers('authorization') authHeader?: string) {
    return this.reportsService.getViolations(authHeader);
  }

  @Get('fines')
  getFines(@Headers('authorization') authHeader?: string) {
    return this.reportsService.getFines(authHeader);
  }

  @Get('inventory')
  getInventory() {
    return this.reportsService.getInventory();
  }
}
