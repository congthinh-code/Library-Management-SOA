
import { Injectable } from '@nestjs/common';
import { CatalogClientService } from './catalog-client.service';
import { ReaderClientService } from './reader-client.service';
import { CirculationClientService } from './circulation-client.service';

@Injectable()
export class ReportsService {
  constructor(
    private readonly catalogClientService: CatalogClientService,
    private readonly readerClientService: ReaderClientService,
    private readonly circulationClientService: CirculationClientService,
  ) {}

  async getBooks() {
    const [booksResult, copiesResult] = await Promise.allSettled([
      this.catalogClientService.getBooksSummary(),
      this.catalogClientService.getCopiesSummary(),
    ]);

    return {
      totalBooks:
        booksResult.status === 'fulfilled'
          ? booksResult.value.totalBooks
          : null,
      totalCopies:
        copiesResult.status === 'fulfilled'
          ? copiesResult.value.totalCopies
          : null,
      availableCopies:
        copiesResult.status === 'fulfilled'
          ? copiesResult.value.availableCopies
          : null,
      byStatus:
        copiesResult.status === 'fulfilled'
          ? copiesResult.value.byStatus
          : null,
      availability: {
        books: booksResult.status === 'fulfilled',
        copies: copiesResult.status === 'fulfilled',
      },
    };
  }

  async getReaders() {
    return this.readerClientService.getReadersSummary();
  }

  async getOverview(authHeader?: string) {
    const [
      booksResult,
      copiesResult,
      readersResult,
      returnsResult,
      loansResult,
    ] = await Promise.allSettled([
      this.catalogClientService.getBooksSummary(),
      this.catalogClientService.getCopiesSummary(),
      this.readerClientService.getReadersSummary(),
      this.circulationClientService.getReturnsSummary(authHeader),
      this.circulationClientService.getLoansSummary(authHeader),
    ]);

    return {
      totalBooks:
        booksResult.status === 'fulfilled'
          ? booksResult.value.totalBooks
          : null,
      totalCopies:
        copiesResult.status === 'fulfilled'
          ? copiesResult.value.totalCopies
          : null,
      availableCopies:
        copiesResult.status === 'fulfilled'
          ? copiesResult.value.availableCopies
          : null,
      totalReaders:
        readersResult.status === 'fulfilled'
          ? readersResult.value.totalReaders
          : null,
      totalReturns:
        returnsResult.status === 'fulfilled'
          ? returnsResult.value.totalReturns
          : null,
      totalLoans:
        loansResult.status === 'fulfilled'
          ? loansResult.value.totalLoans
          : null,
      availability: {
        catalog:
          booksResult.status === 'fulfilled' &&
          copiesResult.status === 'fulfilled',
        readers: readersResult.status === 'fulfilled',
        circulation:
          returnsResult.status === 'fulfilled' &&
          loansResult.status === 'fulfilled',
      },
    };
  }

  async getLoans(authHeader?: string) {
    return this.circulationClientService.getLoansSummary(authHeader);
  }

  async getOverdue(authHeader?: string) {
    return this.circulationClientService.getOverdueSummary(authHeader);
  }

  async getViolations(authHeader?: string) {
    return this.circulationClientService.getViolationsSummary(authHeader);
  }

  async getFines(authHeader?: string) {
    return this.circulationClientService.getFinesSummary(authHeader);
  }

  async getInventory() {
    try {
      const copies = await this.catalogClientService.getCopiesSummary();

      return {
        totalCopies: copies.totalCopies,
        availableCopies: copies.availableCopies,
        byStatus: copies.byStatus,
        availability: true,
      };
    } catch {
      return {
        totalCopies: null,
        availableCopies: null,
        byStatus: null,
        availability: false,
      };
    }
  }
}
