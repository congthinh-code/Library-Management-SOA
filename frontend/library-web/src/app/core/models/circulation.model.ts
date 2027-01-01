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
  heldFor?: {
    reservationId: string;
    reservationCode: string;
    readerId: number;
    expiresAt: string;
  } | null;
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
  data: RenewalRequest & {
    lateFine?: {
      fineId: string;
      fineCode: string;
      overdueDays: number;
      amount: number;
    } | null;
  };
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


// ===============================
// RESERVATIONS
// ===============================

export type ReservationStatus =
  | 'PENDING'
  | 'READY_FOR_PICKUP'
  | 'FULFILLED'
  | 'CANCELLED'
  | 'EXPIRED';

export interface Reservation {
  id: string;
  reservationCode: string;
  readerId: number;
  bookId: string;
  bookCopyId: string | null;
  reservedAt: string;
  expiresAt: string | null;
  fulfilledAt: string | null;
  cancelledAt: string | null;
  status: ReservationStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  queuePosition?: number;
  loan?: {
    id: string;
    loanCode?: string;
  };
}

export interface ReservationListResponse {
  data: Reservation[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ReservationDetailResponse {
  data: Reservation;
}

export interface ReservationQuery {
  page?: number;
  limit?: number;
  status?: ReservationStatus;
  readerId?: number;
  bookId?: string;
}

export interface CancelReservationRequest {
  readerId?: number;
  notes?: string;
}

export interface CancelReservationResponse {
  message: string;
  data: Reservation;
}

// ===============================
// VIOLATIONS
// ===============================

export type ViolationType =
  | 'OVERDUE'
  | 'DAMAGED_BOOK'
  | 'LOST_BOOK'
  | 'OTHER';

export type ViolationStatus =
  | 'OPEN'
  | 'RESOLVED'
  | 'WAIVED';

export interface Violation {
  id: string;
  violationCode: string;
  readerId: number;
  loanId: string | null;
  loanDetailId: string | null;
  violationType: ViolationType;
  overdueDays: number;
  description: string;
  status: ViolationStatus;
  recordedBy: number | null;
  recordedAt: string;
  createdAt: string;
  updatedAt: string;

  loan?: {
    id: string;
    loanCode?: string;
    readerId?: number;
  } | null;

  loanDetail?: {
    id: string;
    bookId?: string;
    bookCopyId?: string;
    dueDate?: string;
    returnDate?: string | null;
  } | null;

  fine?: {
    id: string;
    fineCode?: string;
    amount?: number;
    paidAmount?: number;
    status?: string;
  } | null;
}

export interface ViolationListResponse {
  data: Violation[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ViolationDetailResponse {
  data: Violation;
}

export interface ViolationQuery {
  page?: number;
  limit?: number;
  readerId?: number;
  loanId?: string;
  loanDetailId?: string;
  violationType?: ViolationType;
  status?: ViolationStatus;
}

export interface CreateViolationRequest {
  readerId: number;
  loanId?: string;
  loanDetailId?: string;
  violationType: ViolationType;
  overdueDays?: number;
  description: string;
  recordedBy?: number;
  recordedAt?: string;
}

export interface UpdateViolationRequest {
  description?: string;
  status?: ViolationStatus;
  overdueDays?: number;
  recordedBy?: number;
}

export interface ViolationMutationResponse {
  message: string;
  data: Violation;
}

// ===============================
// FINES
// ===============================

export type FineStatus =
  | 'UNPAID'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'WAIVED';

export type PaymentMethod =
  | 'CASH'
  | 'BANK_TRANSFER'
  | 'EWALLET';

export interface Fine {
  id: string;
  fineCode: string;
  violationId: string;
  readerId: number;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  status: FineStatus;
  paymentMethod: PaymentMethod | null;
  paidAt: string | null;
  collectedBy: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;

  violation?: {
    id: string;
    violationCode?: string;
    violationType?: ViolationType;
    description?: string;
    status?: ViolationStatus;
    loan?: {
      id: string;
      loanCode?: string;
    } | null;
    loanDetail?: {
      id: string;
      bookCopyId?: string;
    } | null;
  } | null;
}

export interface FineListResponse {
  data: Fine[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface FineDetailResponse {
  data: Fine;
}

export interface FineQuery {
  page?: number;
  limit?: number;
  readerId?: number;
  violationId?: string;
  status?: FineStatus;
}

export interface UpdateFinePaymentRequest {
  status?: FineStatus;
  paidAmount?: number;
  paymentMethod?: PaymentMethod;
  collectedBy?: number;
  notes?: string;
}

export interface FineMutationResponse {
  message: string;
  data: Fine;
}

export interface CreateFineRequest {
  violationId: string;
  amount: number;
  createdBy?: number;
  notes?: string;
}

