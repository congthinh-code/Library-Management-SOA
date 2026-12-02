
import {
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CatalogClientService } from './catalog-client.service';

@Injectable()
export class ReportsService {
  constructor(
    private readonly catalogClientService: CatalogClientService,
  ) {}

  async getBooks() {
    const [books, copies] = await Promise.all([
      this.catalogClientService.getBooksSummary(),
      this.catalogClientService.getCopiesSummary(),
    ]);

    return {
      ...books,
      totalCopies: copies.totalCopies,
      availableCopies: copies.availableCopies,
      byStatus: copies.byStatus,
    };
  }

  getOverview() {
    return this.notAvailable('overview');
  }

  getReaders() {
    return this.notAvailable('readers');
  }

  getLoans() {
    return this.notAvailable('loans');
  }

  getOverdue() {
    return this.notAvailable('overdue');
  }

  getViolations() {
    return this.notAvailable('violations');
  }

  getFines() {
    return this.notAvailable('fines');
  }

  getInventory() {
    return this.catalogClientService.getCopiesSummary();
  }

  private notAvailable(report: string): never {
    throw new ServiceUnavailableException(
      `Report "${report}" is waiting for source service API integration`,
    );
  }
}
