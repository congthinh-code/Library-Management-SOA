
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { CirculationService } from '../../../core/services/circulation.service';
import {
  RenewalRequest,
  RenewalRequestStatus,
} from '../../../core/models/circulation.model';

@Component({
  selector: 'app-renewal-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './renewal-list.html',
  styleUrls: ['./renewal-list.css', '../../books/catalog-ui.css'],
})
export class RenewalList implements OnInit {
  renewals = signal<RenewalRequest[]>([]);
  loading = signal(false);
  error = signal('');
  success = signal('');

  page = signal(1);
  limit = 10;
  total = signal(0);
  totalPages = signal(0);

  selectedStatus: RenewalRequestStatus | '' = '';

  selectedRenewal = signal<RenewalRequest | null>(null);
  approvedDueDate = '';
  rejectReason = '';
  processing = signal(false);

  constructor(
    private readonly circulationService: CirculationService,
  ) {}

  ngOnInit(): void {
    this.taiDanhSach();
  }

  taiDanhSach(): void {
    this.loading.set(true);
    this.error.set('');
    this.success.set('');

    this.circulationService.findAllRenewals({
      page: this.page(),
      limit: this.limit,
      status: this.selectedStatus || undefined,
    }).subscribe({
      next: (res) => {
        this.renewals.set(res.data ?? []);
        this.total.set(res.meta?.total ?? 0);
        this.totalPages.set(res.meta?.totalPages ?? 0);
        this.loading.set(false);
      },
      error: (err) => {
        const message = err?.error?.message;

        this.error.set(
          Array.isArray(message)
            ? message.join(', ')
            : message || 'Không tải được danh sách yêu cầu gia hạn.',
        );

        this.loading.set(false);
      },
    });
  }

  timKiem(): void {
    this.page.set(1);
    this.taiDanhSach();
  }

  lamMoi(): void {
    this.selectedStatus = '';
    this.page.set(1);
    this.dongXuLy();
    this.taiDanhSach();
  }

  doiTrang(nextPage: number): void {
    if (nextPage < 1 || nextPage > this.totalPages()) {
      return;
    }

    this.page.set(nextPage);
    this.taiDanhSach();
  }

  moXuLy(item: RenewalRequest): void {
    this.selectedRenewal.set(item);
    this.approvedDueDate = item.requestedDueDate
      ? item.requestedDueDate.substring(0, 10)
      : '';
    this.rejectReason = '';
    this.error.set('');
    this.success.set('');
  }

  dongXuLy(): void {
    this.selectedRenewal.set(null);
    this.approvedDueDate = '';
    this.rejectReason = '';
  }

  duyetYeuCau(): void {
    const item = this.selectedRenewal();

    if (!item || this.processing()) {
      return;
    }

    this.processing.set(true);
    this.error.set('');

    this.circulationService.approveRenewal(
      item.id,
      this.approvedDueDate
        ? { approvedDueDate: this.approvedDueDate }
        : {},
    ).subscribe({
      next: () => {
        this.processing.set(false);
        this.success.set('Đã duyệt yêu cầu gia hạn thành công.');
        this.dongXuLy();
        this.taiDanhSach();
      },
      error: (err) => {
        const message = err?.error?.message;

        this.error.set(
          Array.isArray(message)
            ? message.join(', ')
            : message || 'Không thể duyệt yêu cầu gia hạn.',
        );

        this.processing.set(false);
      },
    });
  }

  tuChoiYeuCau(): void {
    const item = this.selectedRenewal();

    if (!item || this.processing()) {
      return;
    }

    const reason = this.rejectReason.trim();

    if (!reason) {
      this.error.set('Vui lòng nhập lý do từ chối.');
      return;
    }

    this.processing.set(true);
    this.error.set('');

    this.circulationService.rejectRenewal(item.id, {
      rejectReason: reason,
    }).subscribe({
      next: () => {
        this.processing.set(false);
        this.success.set('Đã từ chối yêu cầu gia hạn.');
        this.dongXuLy();
        this.taiDanhSach();
      },
      error: (err) => {
        const message = err?.error?.message;

        this.error.set(
          Array.isArray(message)
            ? message.join(', ')
            : message || 'Không thể từ chối yêu cầu gia hạn.',
        );

        this.processing.set(false);
      },
    });
  }

  tenTrangThai(status: RenewalRequestStatus): string {
    const labels: Record<RenewalRequestStatus, string> = {
      PENDING: 'Chờ duyệt',
      APPROVED: 'Đã duyệt',
      REJECTED: 'Đã từ chối',
    };

    return labels[status] ?? status;
  }

  classTrangThai(status: RenewalRequestStatus): string {
    const classes: Record<RenewalRequestStatus, string> = {
      PENDING: 'status-pending',
      APPROVED: 'status-approved',
      REJECTED: 'status-rejected',
    };

    return classes[status] ?? '';
  }

  dinhDangNgay(value?: string | null): string {
    if (!value) return '—';

    return new Date(value).toLocaleDateString('vi-VN');
  }
}
