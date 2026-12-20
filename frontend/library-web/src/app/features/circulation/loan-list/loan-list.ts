import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import {
  CirculationService,
} from '../../../core/services/circulation.service';

import {
  LoanItem,
  LoanStatus,
} from '../../../core/models/circulation.model';

@Component({
  selector: 'app-loan-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './loan-list.html',
  styleUrls: ['./loan-list.css', '../../books/catalog-ui.css'],
})
export class LoanList implements OnInit {
  loans = signal<LoanItem[]>([]);
  loading = signal(false);
  error = signal('');

  page = signal(1);
  limit = 10;
  total = signal(0);
  totalPages = signal(1);

  selectedStatus: LoanStatus | '' = '';
  overdueOnly = false;
  readerId: string | number = '';

  constructor(
    private readonly circulationService: CirculationService,
  ) {}

  ngOnInit(): void {
    this.taiPhieuMuon();
  }

  taiPhieuMuon(): void {
    this.loading.set(true);
    this.error.set('');
    console.log('[Gọi API] readerId:', this.readerId);

    const readerIdValue = String(this.readerId ?? '').trim();

this.circulationService.findAll({
  page: this.page(),
  limit: this.limit,
  status: this.selectedStatus || undefined,
  overdueOnly: this.overdueOnly ? true : undefined,
  readerId: readerIdValue
    ? Number(readerIdValue)
    : undefined,
  sortOrder: 'DESC',
}).subscribe({
      next: (res) => {
        this.loans.set(res.data ?? []);
        this.total.set(res.meta?.total ?? 0);
        this.totalPages.set(
          Math.max(1, res.meta?.totalPages ?? 1),
        );
        this.loading.set(false);
      },
      error: (err) => {
        const message = err?.error?.message;

        this.error.set(
          Array.isArray(message)
            ? message.join(', ')
            : message || 'Không tải được danh sách phiếu mượn.',
        );

        this.loading.set(false);
      },
    });
  }

  timKiem(): void {
    console.log('[Tìm kiếm] readerId:', this.readerId);
    this.page.set(1);
    this.taiPhieuMuon();
  }

  lamMoi(): void {
    this.selectedStatus = '';
    this.overdueOnly = false;
    this.readerId = '';
    this.page.set(1);
    this.taiPhieuMuon();
  }

  doiTrang(nextPage: number): void {
    if (nextPage < 1 || nextPage > this.totalPages()) {
      return;
    }

    this.page.set(nextPage);
    this.taiPhieuMuon();
  }

  tenTrangThai(status: LoanStatus): string {
    const labels: Record<LoanStatus, string> = {
      BORROWED: 'Đang mượn',
      PARTIALLY_RETURNED: 'Trả một phần',
      RETURNED: 'Đã trả',
      OVERDUE: 'Quá hạn',
    };

    return labels[status] ?? status;
  }

  ngayQuaHan(loan: LoanItem): boolean {
    return loan.isOverdue || loan.status === 'OVERDUE';
  }

  soLuongSach(loan: LoanItem): number {
    return loan.details?.length ?? 0;
  }
}
