import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { CirculationService } from '../../../core/services/circulation.service';
import {
  Violation,
  ViolationType,
  ViolationStatus,
} from '../../../core/models/circulation.model';

@Component({
  selector: 'app-violation-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './violation-list.html',
  styleUrls: ['./violation-list.css', '../../books/catalog-ui.css'],
})
export class ViolationList implements OnInit {
  violations = signal<Violation[]>([]);
  loading = signal(false);
  detailLoading = signal(false);
  processing = signal(false);

  error = signal('');
  success = signal('');

  page = signal(1);
  limit = 10;
  total = signal(0);
  totalPages = signal(0);

  selectedStatus: ViolationStatus | '' = '';
  selectedType: ViolationType | '' = '';
  selectedReaderId = '';

  selectedViolation = signal<Violation | null>(null);
  showCreate = signal(false);

  // Form tạo vi phạm
  createReaderId = '';
  createLoanId = '';
  createLoanDetailId = '';
  createType: ViolationType = 'OVERDUE';
  createOverdueDays = 1;
  createDescription = '';
  createRecordedBy = '';

  // Form cập nhật vi phạm
  editDescription = '';
  editStatus: ViolationStatus = 'OPEN';
  editOverdueDays = 0;
  editRecordedBy = '';

  readonly violationTypes: ViolationType[] = [
    'OVERDUE',
    'DAMAGED_BOOK',
    'LOST_BOOK',
    'OTHER',
  ];

  readonly violationStatuses: ViolationStatus[] = [
    'OPEN',
    'RESOLVED',
    'WAIVED',
  ];

  constructor(
    private readonly circulationService: CirculationService,
  ) {}

  ngOnInit(): void {
    this.taiDanhSach();
  }

  taiDanhSach(): void {
    this.loading.set(true);
    this.error.set('');

    this.circulationService.findAllViolations({
      page: this.page(),
      limit: this.limit,
      status: this.selectedStatus || undefined,
      violationType: this.selectedType || undefined,
      readerId: this.selectedReaderId
        ? Number(this.selectedReaderId)
        : undefined,
    }).subscribe({
      next: (res) => {
        this.violations.set(res.data ?? []);
        this.total.set(res.meta?.total ?? 0);
        this.totalPages.set(res.meta?.totalPages ?? 0);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(this.layThongBaoLoi(
          err,
          'Không tải được danh sách vi phạm.',
        ));
        this.loading.set(false);
      },
    });
  }

  timKiem(): void {
    if (
      this.selectedReaderId &&
      (!Number.isInteger(Number(this.selectedReaderId)) ||
        Number(this.selectedReaderId) <= 0)
    ) {
      this.error.set('Mã độc giả phải là số nguyên dương.');
      return;
    }

    this.page.set(1);
    this.taiDanhSach();
  }

  lamMoi(): void {
    this.selectedStatus = '';
    this.selectedType = '';
    this.selectedReaderId = '';

    this.page.set(1);
    this.dongChiTiet();
    this.dongTaoMoi();

    this.error.set('');
    this.success.set('');
    this.taiDanhSach();
  }

  doiTrang(nextPage: number): void {
    if (
      nextPage < 1 ||
      nextPage > this.totalPages() ||
      this.loading()
    ) {
      return;
    }

    this.page.set(nextPage);
    this.taiDanhSach();
  }

  moChiTiet(item: Violation): void {
    this.selectedViolation.set(item);
    this.error.set('');
    this.detailLoading.set(true);

    this.circulationService.findOneViolation(item.id).subscribe({
      next: (res) => {
        const violation = res.data;
        this.selectedViolation.set(violation);

        this.editDescription = violation.description ?? '';
        this.editStatus = violation.status;
        this.editOverdueDays = violation.overdueDays ?? 0;
        this.editRecordedBy = violation.recordedBy != null
          ? String(violation.recordedBy)
          : '';

        this.detailLoading.set(false);
      },
      error: (err) => {
        this.error.set(this.layThongBaoLoi(
          err,
          'Không tải được chi tiết vi phạm.',
        ));
        this.detailLoading.set(false);
      },
    });
  }

  dongChiTiet(): void {
    this.selectedViolation.set(null);
    this.detailLoading.set(false);
  }

  moTaoMoi(): void {
    this.resetCreateForm();
    this.error.set('');
    this.success.set('');
    this.showCreate.set(true);
  }

  dongTaoMoi(): void {
    this.showCreate.set(false);
    this.resetCreateForm();
  }

  resetCreateForm(): void {
    this.createReaderId = '';
    this.createLoanId = '';
    this.createLoanDetailId = '';
    this.createType = 'OVERDUE';
    this.createOverdueDays = 1;
    this.createDescription = '';
    this.createRecordedBy = '';
  }

  taoViPham(): void {
    if (this.processing()) return;

    const readerId = Number(this.createReaderId);
    const recordedBy = this.createRecordedBy
      ? Number(this.createRecordedBy)
      : undefined;

    if (
      !this.createReaderId ||
      !Number.isInteger(readerId) ||
      readerId <= 0
    ) {
      this.error.set('Mã độc giả phải là số nguyên dương.');
      return;
    }

    if (
      this.createRecordedBy &&
      (!Number.isInteger(recordedBy) || (recordedBy ?? 0) <= 0)
    ) {
      this.error.set('Mã người ghi nhận phải là số nguyên dương.');
      return;
    }

    if (
      this.createType === 'OVERDUE' &&
      (!Number.isInteger(this.createOverdueDays) ||
        this.createOverdueDays <= 0)
    ) {
      this.error.set('Số ngày quá hạn phải lớn hơn 0.');
      return;
    }

    if (!this.createDescription.trim()) {
      this.error.set('Vui lòng nhập mô tả vi phạm.');
      return;
    }

    const request = {
      readerId,
      loanId: this.createLoanId.trim() || undefined,
      loanDetailId: this.createLoanDetailId.trim() || undefined,
      violationType: this.createType,
      overdueDays: this.createType === 'OVERDUE'
        ? this.createOverdueDays
        : 0,
      description: this.createDescription.trim(),
      recordedBy,
    };

    this.processing.set(true);
    this.error.set('');

    this.circulationService.createViolation(request).subscribe({
      next: (res) => {
        this.processing.set(false);
        this.success.set(
          `Đã tạo vi phạm ${res.data?.violationCode ?? ''}.`,
        );
        this.dongTaoMoi();
        this.page.set(1);
        this.taiDanhSach();
      },
      error: (err) => {
        this.error.set(this.layThongBaoLoi(
          err,
          'Không thể tạo vi phạm.',
        ));
        this.processing.set(false);
      },
    });
  }

  capNhatViPham(): void {
    const item = this.selectedViolation();

    if (!item || this.processing()) return;

    if (!this.editDescription.trim()) {
      this.error.set('Mô tả vi phạm không được để trống.');
      return;
    }

    if (
      item.violationType === 'OVERDUE' &&
      (!Number.isInteger(this.editOverdueDays) ||
        this.editOverdueDays <= 0)
    ) {
      this.error.set('Số ngày quá hạn phải lớn hơn 0.');
      return;
    }

    if (
      this.editRecordedBy &&
      (!Number.isInteger(Number(this.editRecordedBy)) ||
        Number(this.editRecordedBy) <= 0)
    ) {
      this.error.set('Mã người ghi nhận phải là số nguyên dương.');
      return;
    }

    const request = {
      description: this.editDescription.trim(),
      status: this.editStatus,
      overdueDays: item.violationType === 'OVERDUE'
        ? this.editOverdueDays
        : 0,
      recordedBy: this.editRecordedBy
        ? Number(this.editRecordedBy)
        : undefined,
    };

    this.processing.set(true);
    this.error.set('');

    this.circulationService.updateViolation(item.id, request).subscribe({
      next: (res) => {
        this.processing.set(false);
        this.success.set(
          `Đã cập nhật vi phạm ${res.data?.violationCode ?? item.violationCode}.`,
        );
        this.dongChiTiet();
        this.taiDanhSach();
      },
      error: (err) => {
        this.error.set(this.layThongBaoLoi(
          err,
          'Không thể cập nhật vi phạm.',
        ));
        this.processing.set(false);
      },
    });
  }

  tenLoai(type: ViolationType): string {
    const labels: Record<ViolationType, string> = {
      OVERDUE: 'Trả sách quá hạn',
      DAMAGED_BOOK: 'Làm hỏng sách',
      LOST_BOOK: 'Làm mất sách',
      OTHER: 'Khác',
    };

    return labels[type] ?? type;
  }

  tenTrangThai(status: ViolationStatus): string {
    const labels: Record<ViolationStatus, string> = {
      OPEN: 'Chưa xử lý',
      RESOLVED: 'Đã giải quyết',
      WAIVED: 'Đã miễn',
    };

    return labels[status] ?? status;
  }

  classTrangThai(status: ViolationStatus): string {
    const classes: Record<ViolationStatus, string> = {
      OPEN: 'status-open',
      RESOLVED: 'status-resolved',
      WAIVED: 'status-waived',
    };

    return classes[status] ?? '';
  }

  dinhDangNgay(value?: string | null): string {
    if (!value) return '—';

    return new Date(value).toLocaleString('vi-VN');
  }

  dinhDangTien(value?: number | null): string {
    if (value == null) return '—';

    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
    }).format(value);
  }

  private layThongBaoLoi(err: any, fallback: string): string {
    const message = err?.error?.message;

    return Array.isArray(message)
      ? message.join(', ')
      : message || fallback;
  }
}