import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { CIRCULATION_API_URL } from '../cauhinh';
import { PagedResponse } from '../models/catalog.model';
import { LoanItem, LoanDetailStatus, RenewalRequest, Reservation, Violation, Fine } from '../models/circulation.model';

@Injectable({ providedIn: 'root' })
export class ReaderPortalService {
  private readonly api = `${CIRCULATION_API_URL}/reader-portal`;
  constructor(private readonly http: HttpClient) {}

  private list<T>(resource: string, page: number, extra: Record<string,string> = {}) {
    let params = new HttpParams().set('page', page).set('limit', 10);
    for (const [key, value] of Object.entries(extra)) {
      if (value) params = params.set(key, value);
    }
    return this.http.get<PagedResponse<T>>(`${this.api}/${resource}`, { params });
  }

  loans(page: number, status: LoanDetailStatus | '') {
    return this.list<LoanItem>('loans', page, { detailStatus: status });
  }
  renewals(page: number) { return this.list<RenewalRequest>('renewals', page); }
  reservations(page: number) { return this.list<Reservation>('reservations', page); }
  violations(page: number) { return this.list<Violation>('violations', page); }
  fines(page: number) { return this.list<Fine>('fines', page); }

  requestRenewal(loanDetailId: string, requestedDueDate: string, reason: string) {
    return this.http.post(`${this.api}/renewals`, {
      loanDetailId: String(loanDetailId), requestedDueDate,
      ...(reason.trim() ? { reason: reason.trim() } : {}),
    });
  }
  reserve(bookId: string) {
    return this.http.post(`${this.api}/reservations`, { bookId: String(bookId) });
  }
  requestBorrow(bookId: string) {
    return this.http.post<{ message: string }>(`${this.api}/borrow-requests`, { bookId: String(bookId) });
  }
  cancelReservation(id: string) {
    return this.http.patch(`${this.api}/reservations/${encodeURIComponent(id)}/cancel`, {});
  }
}
