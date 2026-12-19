export type LoanStatus =
  | 'BORROWED'
  | 'PARTIALLY_RETURNED'
  | 'RETURNED'
  | 'OVERDUE';

export type LoanDetailStatus =
  | 'BORROWED'
  | 'RETURNED'
  | 'OVERDUE'
  | 'LOST';

export interface LoanDetailItem {
  id: string;
  bookId: string;
  bookCopyId: string;
  dueDate: string;
  returnDate: string | null;
  renewalCount: number;
  returnCondition: 'GOOD' | 'DAMAGED' | 'LOST' | null;
  status: LoanDetailStatus;
  isOverdue: boolean;
  notes: string | null;
    copyBarcode?: string;
  currentCatalogCopyStatus?: string;
  renewalRequests?: unknown[];
}

export interface LoanItem {
  id: string;
  loanCode: string;
  readerId: number;
  reservationId: string | null;
  staffId: number | null;
  borrowDate: string;
  dueDate: string;
  status: LoanStatus;
  isOverdue: boolean;
  notes: string | null;
  details: LoanDetailItem[];
  violations?: unknown[];
  createdAt: string;
  updatedAt: string;
}

export interface LoanListResponse {
  data: LoanItem[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface LoanDetailResponse {
  data: LoanItem;
}

// ===============================
// RETURN BOOKS
// ===============================

export type ReturnCondition = 'GOOD' | 'DAMAGED' | 'LOST';

export interface ReturnBookItemRequest {
  bookCopyId: string;
  condition?: ReturnCondition;
  notes?: string;
}

export interface CreateReturnRequest {
  loanId: string;
  staffId?: number;
  items: ReturnBookItemRequest[];
  notes?: string;
}

export interface ReturnViolation {
  id: string;
  violationCode: string;
  violationType: string;
  overdueDays: number;
  description: string;
  status: string;
  fine?: {
    id: string;
    fineCode: string;
    amount: number;
    paidAmount?: number;
    status: string;
  } | null;
}

export interface ReturnFine {
  id: string;
  fineCode: string;
  violationId: string;
  amount: number;
  status: string;
}

export interface ReturnedItem {
  returnId: string;
  loanDetailId: string;
  bookId: string;
  bookCopyId: string;
  dueDate: string;
  returnDate: string;
  returnCondition: ReturnCondition;
  status: LoanDetailStatus;
}

export interface CreateReturnResponse {
  message: string;
  data: {
    loanId: string;
    loanCode: string;
    readerId: number;
    loanStatus: LoanStatus;
    returnDate: string;
    returnedItems: ReturnedItem[];
    violations: ReturnViolation[];
    fines: ReturnFine[];
  };
}

export interface ReturnRecord {
  returnId: string;
  loanId: string;
  loanCode: string;
  readerId: number;
  staffId?: number;
  bookId: string;
  bookCopyId: string;
  borrowDate: string;
  dueDate: string;
  returnDate: string;
  returnCondition: ReturnCondition;
  status: LoanDetailStatus;
  notes?: string | null;
  loanStatus?: LoanStatus;
  violations: ReturnViolation[];
}

export interface ReturnListResponse {
  data: ReturnRecord[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ReturnDetailResponse {
  data: ReturnRecord;
}

export interface ReturnQuery {
  page?: number;
  limit?: number;
  loanId?: string;
  readerId?: number;
  condition?: ReturnCondition;
}


// ===============================
// RENEWAL REQUESTS
// ===============================

export type RenewalRequestStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED';

export interface RenewalRequest {
  id: string;
  loanDetailId: string;
  readerId: number;
  previousDueDate: string;
  requestedDueDate: string | null;
  approvedDueDate: string | null;
  reason: string | null;
  status: RenewalRequestStatus;
  processedBy: number | null;
  processedAt: string | null;
  rejectReason: string | null;
  createdAt: string;
  updatedAt: string;
  loanDetail?: {
    id: string;
    bookId?: string;
    bookCopyId?: string;
    dueDate?: string;
    renewalCount?: number;
    status?: LoanDetailStatus;
    loan?: {
      id: string;
      loanCode?: string;
      readerId?: number;
    };
  };
}

export interface RenewalListResponse {
  data: RenewalRequest[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface RenewalDetailResponse {
  data: RenewalRequest;
}

export interface RenewalQuery {
  page?: number;
  limit?: number;
  status?: RenewalRequestStatus;
  readerId?: number;
  loanDetailId?: string;
}

export interface ApproveRenewalRequest {
  approvedDueDate?: string;
}

export interface RejectRenewalRequest {
  rejectReason: string;
}

