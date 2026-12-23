export interface BooksReportResponse {
  totalBooks: number | null;
  totalCopies: number | null;
  availableCopies: number | null;
  byStatus: Record<string, number> | null;
  availability?: {
    books: boolean;
    copies: boolean;
  };
}

export interface OverviewReportResponse {
  totalBooks: number | null;
  totalCopies: number | null;
  availableCopies: number | null;
  totalReaders: number | null;
  totalReturns: number | null;
  totalLoans: number | null;
  availability?: {
    catalog: boolean;
    readers: boolean;
    circulation: boolean;
  };
}

export interface InventoryReportResponse {
  totalCopies: number | null;
  availableCopies: number | null;
  byStatus: Record<string, number> | null;
  availability?: boolean;
}

export interface OptionalReportResult<T> {
  available: boolean;
  data: T | null;
  message?: string;
}

export interface OverdueReportResponse {
  totalOverdueLoans: number;
}

export interface ViolationsReportResponse {
  totalViolations: number;
  byType: Record<string, number>;
  byStatus: Record<string, number>;
}

export interface FinesReportResponse {
  totalFines: number;
  totalFineAmount: number;
  totalPaidAmount: number;
  totalOutstandingAmount: number;
  unpaidFines: number;
  paidFines: number;
  waivedFines: number;
}
