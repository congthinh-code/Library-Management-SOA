import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { catchError, forkJoin, of } from 'rxjs';
import { ReportService } from '../../../core/services/report.service';
import {
  BooksReportResponse,
  OptionalReportResult,
  OverviewReportResponse,
} from '../../../core/models/report.model';
import { extractCatalogError } from '../../../core/models/catalog.model';

interface StatusBarItem {
  key: string;
  label: string;
  count: number;
  percent: number;
  colorClass: string;
}

const STATUS_META: Record<string, { label: string; colorClass: string }> = {
  AVAILABLE: { label: 'Sẵn sàng', colorClass: 'avail' },
  ON_LOAN: { label: 'Đang mượn', colorClass: 'loan' },
  ON_HOLD: { label: 'Đang giữ', colorClass: 'hold' },
  DAMAGED: { label: 'Hư hỏng', colorClass: 'damaged' },
  LOST: { label: 'Mất', colorClass: 'lost' },
};

@Component({
  selector: 'app-report-dashboard',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './report-dashboard.html',
  styleUrls: ['../../books/catalog-ui.css', './report-dashboard.css'],
})
export class ReportDashboard implements OnInit {
  overviewReport = signal<OverviewReportResponse | null>(null);
  booksReport = signal<BooksReportResponse | null>(null);
  overdueReport = signal<OptionalReportResult<Record<string, unknown>>>({
    available: false,
    data: null,
  });

  loading = signal(false);
  error = signal('');

  totalBooks = computed(
    () => this.overviewReport()?.totalBooks ?? this.booksReport()?.totalBooks ?? null,
  );

  totalCopies = computed(
    () => this.overviewReport()?.totalCopies ?? this.booksReport()?.totalCopies ?? null,
  );

  availableCopies = computed(
    () =>
      this.overviewReport()?.availableCopies ??
      this.booksReport()?.availableCopies ??
      null,
  );

  totalReaders = computed(() => this.overviewReport()?.totalReaders ?? null);
  totalLoans = computed(() => this.overviewReport()?.totalLoans ?? null);
  totalReturns = computed(() => this.overviewReport()?.totalReturns ?? null);

  statusBars = computed<StatusBarItem[]>(() => {
    const report = this.booksReport();
    if (!report?.byStatus) return [];

    const total = report.totalCopies || 0;
    const byStatus = report.byStatus;
    const orderedKeys = [
      ...Object.keys(STATUS_META),
      ...Object.keys(byStatus).filter((k) => !(k in STATUS_META)),
    ];

    return orderedKeys
      .filter((key) => key in STATUS_META || (byStatus[key] ?? 0) > 0)
      .map((key) => {
        const count = byStatus[key] ?? 0;
        const meta = STATUS_META[key] ?? { label: key, colorClass: 'lost' };
        return {
          key,
          label: meta.label,
          count,
          percent: total > 0 ? Math.round((count / total) * 100) : 0,
          colorClass: meta.colorClass,
        };
      });
  });

  overdueItems = computed<Record<string, unknown>[]>(() => {
    const d = this.overdueReport().data;
    if (!d) return [];
    const list = d['items'] ?? d['data'];
    return Array.isArray(list) ? (list as Record<string, unknown>[]) : [];
  });

  constructor(private readonly reportService: ReportService) {}

  ngOnInit(): void {
    this.taiBaoCao();
  }

  taiBaoCao(): void {
    this.loading.set(true);
    this.error.set('');

    forkJoin({
      overview: this.reportService
        .getOverview()
        .pipe(catchError(() => of(null))),
      books: this.reportService
        .getBooksReport()
        .pipe(catchError(() => of(null))),
      overdue: this.reportService.getOptionalReport('overdue'),
    }).subscribe({
      next: ({ overview, books, overdue }) => {
        this.overviewReport.set(overview);
        this.booksReport.set(books);
        this.overdueReport.set(overdue);

        if (!overview && !books) {
          this.error.set(
            'Không tải được dữ liệu báo cáo. Vui lòng kiểm tra lại dịch vụ báo cáo.',
          );
        }
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(
          extractCatalogError(err, 'Không tải được số liệu thống kê từ máy chủ.'),
        );
        this.loading.set(false);
      },
    });
  }
}
