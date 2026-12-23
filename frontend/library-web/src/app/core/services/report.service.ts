import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, map, of } from 'rxjs';
import { REPORTING_API_URL } from '../cauhinh';
import {
  BooksReportResponse,
  InventoryReportResponse,
  OptionalReportResult,
  OverviewReportResponse,
} from '../models/report.model';

@Injectable({ providedIn: 'root' })
export class ReportService {
  private readonly baseUrl = `${REPORTING_API_URL}/reports`;

  constructor(private readonly http: HttpClient) {}

  getOverview(): Observable<OverviewReportResponse> {
    return this.http.get<OverviewReportResponse>(`${this.baseUrl}/overview`);
  }

  getBooksReport(): Observable<BooksReportResponse> {
    return this.http.get<BooksReportResponse>(`${this.baseUrl}/books`);
  }

  getInventoryReport(): Observable<InventoryReportResponse> {
    return this.http.get<InventoryReportResponse>(`${this.baseUrl}/inventory`);
  }

  getOptionalReport<T = Record<string, unknown>>(
    endpoint: 'readers' | 'loans' | 'overdue' | 'violations' | 'fines',
  ): Observable<OptionalReportResult<T>> {
    return this.http.get<T>(`${this.baseUrl}/${endpoint}`).pipe(
      map((data) => ({ available: true, data })),
      catchError((err) =>
        of({
          available: false,
          data: null,
          message:
            err?.status === 503
              ? 'Chưa có dữ liệu thống kê'
              : 'Chưa thể tải số liệu',
        }),
      ),
    );
  }
}
