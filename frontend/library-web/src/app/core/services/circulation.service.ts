import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { CIRCULATION_API_URL } from '../cauhinh';
import {
  LoanListResponse,
  LoanDetailResponse,
  LoanStatus,
  LoanDetailStatus,
  CreateReturnRequest,
  CreateReturnResponse,
  ReturnListResponse,
  ReturnDetailResponse,
  ReturnQuery,
  RenewalListResponse,
  RenewalDetailResponse,
  RenewalQuery,
  ApproveRenewalRequest,
  RejectRenewalRequest,
  ReservationListResponse,
  ReservationDetailResponse,
  ReservationQuery,
  CancelReservationRequest,
  CancelReservationResponse,
  ViolationListResponse,
  ViolationDetailResponse,
  ViolationQuery,
  CreateViolationRequest,
  UpdateViolationRequest,
  ViolationMutationResponse,
    FineListResponse,
  FineDetailResponse,
  FineQuery,
  CreateFineRequest,
  UpdateFinePaymentRequest,
  FineMutationResponse,
} from '../models/circulation.model';

export interface LoanQuery {
  page?: number;
  limit?: number;
  readerId?: number;
  status?: LoanStatus;
  detailStatus?: LoanDetailStatus;
  overdueOnly?: boolean;
  fromDate?: string;
  toDate?: string;
  sortOrder?: 'ASC' | 'DESC';
}

@Injectable({
  providedIn: 'root',
})
export class CirculationService {
  private readonly apiUrl = CIRCULATION_API_URL;

  constructor(private readonly http: HttpClient) {}

  findAll(query: LoanQuery = {}): Observable<LoanListResponse> {
    let params = new HttpParams();

    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    });

    return this.http.get<LoanListResponse>(
      `${this.apiUrl}/loans`,
      { params },
    );
  }

  findOne(id: string): Observable<LoanDetailResponse> {
  return this.http.get<LoanDetailResponse>(
    `${this.apiUrl}/loans/${id}`,
  );
}
  // Ghi nhận trả sách
  createReturn(
    request: CreateReturnRequest,
  ): Observable<CreateReturnResponse> {
    return this.http.post<CreateReturnResponse>(
      `${this.apiUrl}/returns`,
      request,
    );
  }

  // Lấy danh sách lượt trả sách
  findAllReturns(
    query: ReturnQuery = {},
  ): Observable<ReturnListResponse> {
    let params = new HttpParams();

    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    });

    return this.http.get<ReturnListResponse>(
      `${this.apiUrl}/returns`,
      { params },
    );
  }

  // Lấy chi tiết lượt trả sách
  findOneReturn(id: string): Observable<ReturnDetailResponse> {
    return this.http.get<ReturnDetailResponse>(
      `${this.apiUrl}/returns/${id}`,
    );
  }


  // ===============================
  // RENEWAL REQUESTS
  // ===============================

  findAllRenewals(
    query: RenewalQuery = {},
  ): Observable<RenewalListResponse> {
    let params = new HttpParams();

    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    });

    return this.http.get<RenewalListResponse>(
      `${this.apiUrl}/renewals`,
      { params },
    );
  }

  findOneRenewal(id: string): Observable<RenewalDetailResponse> {
    return this.http.get<RenewalDetailResponse>(
      `${this.apiUrl}/renewals/${id}`,
    );
  }

  createRenewal(
    request: {
      loanDetailId: string;
      readerId: number;
      requestedDueDate: string;
      reason?: string;
    },
  ): Observable<RenewalDetailResponse> {
    return this.http.post<RenewalDetailResponse>(
      `${this.apiUrl}/renewals`,
      request,
    );
  }

  approveRenewal(
    id: string,
    request: ApproveRenewalRequest = {},
  ): Observable<RenewalDetailResponse> {
    return this.http.patch<RenewalDetailResponse>(
      `${this.apiUrl}/renewals/${id}/approve`,
      request,
    );
  }

  rejectRenewal(
    id: string,
    request: RejectRenewalRequest,
  ): Observable<RenewalDetailResponse> {
    return this.http.patch<RenewalDetailResponse>(
      `${this.apiUrl}/renewals/${id}/reject`,
      request,
    );
  }


  // ===============================
  // RESERVATIONS
  // ===============================

  // Lấy danh sách đặt trước
  findAllReservations(
    query: ReservationQuery = {},
  ): Observable<ReservationListResponse> {
    let params = new HttpParams();

    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    });

    return this.http.get<ReservationListResponse>(
      `${this.apiUrl}/reservations`,
      { params },
    );
  }

  // Lấy chi tiết phiếu đặt trước
  findOneReservation(
    id: string,
  ): Observable<ReservationDetailResponse> {
    return this.http.get<ReservationDetailResponse>(
      `${this.apiUrl}/reservations/${id}`,
    );
  }

  fulfillBorrowRequest(id: string, bookCopyId: string): Observable<LoanDetailResponse> {
    return this.http.post<LoanDetailResponse>(
      `${this.apiUrl}/reader-portal/borrow-requests/${encodeURIComponent(id)}/fulfill`,
      { bookCopyId: String(bookCopyId) },
    );
  }

  // Hủy phiếu đặt trước
  cancelReservation(
    id: string,
    request: CancelReservationRequest = {},
  ): Observable<CancelReservationResponse> {
    return this.http.patch<CancelReservationResponse>(
      `${this.apiUrl}/reservations/${id}/cancel`,
      request,
    );
  }

  // ===============================
// VIOLATIONS
// ===============================

// Lấy danh sách vi phạm
findAllViolations(
  query: ViolationQuery = {},
): Observable<ViolationListResponse> {
  let params = new HttpParams();

  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params = params.set(key, String(value));
    }
  });

  return this.http.get<ViolationListResponse>(
    `${this.apiUrl}/violations`,
    { params },
  );
}

// Lấy chi tiết vi phạm
findOneViolation(
  id: string,
): Observable<ViolationDetailResponse> {
  return this.http.get<ViolationDetailResponse>(
    `${this.apiUrl}/violations/${id}`,
  );
}

// Ghi nhận vi phạm
createViolation(
  request: CreateViolationRequest,
): Observable<ViolationMutationResponse> {
  return this.http.post<ViolationMutationResponse>(
    `${this.apiUrl}/violations`,
    request,
  );
}

// Cập nhật vi phạm
updateViolation(
  id: string,
  request: UpdateViolationRequest,
): Observable<ViolationMutationResponse> {
  return this.http.patch<ViolationMutationResponse>(
    `${this.apiUrl}/violations/${id}`,
    request,
  );
}

  // ===============================
  // FINES
  // ===============================

  // Lấy danh sách khoản phạt
  findAllFines(
    query: FineQuery = {},
  ): Observable<FineListResponse> {
    let params = new HttpParams();

    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    });

    return this.http.get<FineListResponse>(
      `${this.apiUrl}/fines`,
      { params },
    );
  }

  // Lấy chi tiết khoản phạt
  findOneFine(
    id: string,
  ): Observable<FineDetailResponse> {
    return this.http.get<FineDetailResponse>(
      `${this.apiUrl}/fines/${id}`,
    );
  }

  // Tạo khoản phạt từ vi phạm
  createFine(
    request: CreateFineRequest,
  ): Observable<FineMutationResponse> {
    return this.http.post<FineMutationResponse>(
      `${this.apiUrl}/fines`,
      request,
    );
  }

  // Cập nhật thanh toán hoặc miễn khoản phạt
  updateFinePayment(
    id: string,
    request: UpdateFinePaymentRequest,
  ): Observable<FineMutationResponse> {
    return this.http.patch<FineMutationResponse>(
      `${this.apiUrl}/fines/${id}/payment`,
      request,
    );
  }

}
