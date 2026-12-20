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

}
