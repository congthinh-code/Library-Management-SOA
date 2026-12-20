
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { CirculationService } from '../../../core/services/circulation.service';
import {
  Fine,
  FineStatus,
  PaymentMethod,
} from '../../../core/models/circulation.model';

@Component({
  selector: 'app-fine-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './fine-list.html',
  styleUrls: ['./fine-list.css', '../../books/catalog-ui.css'],
})
export class FineList implements OnInit {
  fines = signal<Fine[]>([]);
  loading = signal(false);
  detailLoading = signal(false);
  processing = signal(false);

  error = signal('');
  success = signal('');

  page = signal(1);
  limit = 10;
  total = signal(0);
  totalPages = signal(0);

  selectedStatus: FineStatus | '' = '';
  selectedReaderId = '';

  selectedFine = signal<Fine | null>(null);

  showCreate = signal(false);

  // Form tạo khoản phạt
  createViolationId = '';
  createAmount: number | null = null;
  createNotes = '';

  // Form thanh toán
  paymentAmount: number | null = null;
  paymentMethod: PaymentMethod = 'CASH';
  paymentNotes = '';

  readonly fineStatuses: FineStatus[] = [
    'UNPAID',
    'PARTIALLY_PAID',
    'PAID',
    'WAIVED',
  ];

  readonly paymentMethods: PaymentMethod[] = [
    'CASH',
    'BANK_TRANSFER',
    'EWALLET',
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

    this.circulationService.findAllFines({
      page: this.page(),
      limit: this.limit,
      status: this.selectedStatus || undefined,
      readerId: this.selectedReaderId
        ? Number(this.selectedReaderId)
        : undefined,
    }).subscribe({
      next: (res) => {
        this.fines.set(res.data ?? []);
        this.total.set(res.meta?.total ?? 0);
        this.totalPages.set(res.meta?.totalPages ?? 0);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(this.layThongBaoLoi(
          err,
          'Không tải được danh sách khoản phạt.',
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

  moChiTiet(item: Fine): void {
    this.selectedFine.set(item);
    this.error.set('');
    this.success.set('');
    this.detailLoading.set(true);

    this.circulationService.findOneFine(item.id).subscribe({
      next: (res) => {
        const fine = res.data;

        this.selectedFine.set(fine);

        this.paymentAmount = Number(fine.remainingAmount);
        this.paymentMethod = fine.paymentMethod ?? 'CASH';
        this.paymentNotes = '';

        this.detailLoading.set(false);
      },
      error: (err) => {
        this.error.set(this.layThongBaoLoi(
          err,
          'Không tải được chi tiết khoản phạt.',
        ));
        this.detailLoading.set(false);
      },
    });
  }

  dongChiTiet(): void {
    this.selectedFine.set(null);
    this.detailLoading.set(false);
    this.resetPaymentForm();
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
    this.createViolationId = '';
    this.createAmount = null;
    this.createNotes = '';
  }

  resetPaymentForm(): void {
    this.paymentAmount = null;
    this.paymentMethod = 'CASH';
    this.paymentNotes = '';
  }

  taoKhoanPhat(): void {
    if (this.processing()) return;

    const violationId = this.createViolationId.trim();
    const amount = Number(this.createAmount);

    if (!violationId) {
      this.error.set('Vui lòng nhập mã vi phạm.');
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      this.error.set('Số tiền phạt phải lớn hơn 0.');
      return;
    }

    this.processing.set(true);
    this.error.set('');

    this.circulationService.createFine({
      violationId,
      amount,
      notes: this.createNotes.trim() || undefined,
    }).subscribe({
      next: (res) => {
        this.success.set(
          res.message || 'Tạo khoản phạt thành công.',
        );

        this.processing.set(false);
        this.dongTaoMoi();
        this.page.set(1);
        this.taiDanhSach();
      },
      error: (err) => {
        this.error.set(this.layThongBaoLoi(
          err,
          'Không thể tạo khoản phạt.',
        ));
        this.processing.set(false);
      },
    });
  }

  thanhToan(): void {
    const fine = this.selectedFine();

    if (!fine || this.processing()) return;

    if (
      fine.status === 'PAID' ||
      fine.status === 'WAIVED'
    ) {
      this.error.set('Khoản phạt này không thể thanh toán.');
      return;
    }

    const amount = Number(this.paymentAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
      this.error.set('Số tiền thanh toán phải lớn hơn 0.');
      return;
    }

    if (amount > Number(fine.remainingAmount)) {
      this.error.set('Số tiền thanh toán vượt quá số tiền còn lại.');
      return;
    }

    this.processing.set(true);
    this.error.set('');

    this.circulationService.updateFinePayment(fine.id, {
      paidAmount: amount,
      paymentMethod: this.paymentMethod,
      notes: this.paymentNotes.trim() || undefined,
    }).subscribe({
      next: (res) => {
        this.success.set(
          res.message || 'Ghi nhận thanh toán thành công.',
        );

        this.processing.set(false);
        this.moChiTietSauCapNhat(fine.id);
        this.taiDanhSach();
      },
      error: (err) => {
        this.error.set(this.layThongBaoLoi(
          err,
          'Không thể ghi nhận thanh toán.',
        ));
        this.processing.set(false);
      },
    });
  }

  mienKhoanPhat(): void {
    const fine = this.selectedFine();

    if (!fine || this.processing()) return;

    if (
      fine.status === 'PAID' ||
      fine.status === 'WAIVED'
    ) {
      this.error.set('Khoản phạt này không thể miễn.');
      return;
    }

    const confirmed = window.confirm(
      `Bạn có chắc chắn muốn miễn khoản phạt ${fine.fineCode}?`,
    );

    if (!confirmed) return;

    this.processing.set(true);
    this.error.set('');

    this.circulationService.updateFinePayment(fine.id, {
      status: 'WAIVED',
      notes: this.paymentNotes.trim() || undefined,
    }).subscribe({
      next: (res) => {
        this.success.set(
          res.message || 'Đã miễn khoản phạt thành công.',
        );

        this.processing.set(false);
        this.moChiTietSauCapNhat(fine.id);
        this.taiDanhSach();
      },
      error: (err) => {
        this.error.set(this.layThongBaoLoi(
          err,
          'Không thể miễn khoản phạt.',
        ));
        this.processing.set(false);
      },
    });
  }

  private moChiTietSauCapNhat(id: string): void {
    this.circulationService.findOneFine(id).subscribe({
      next: (res) => {
        this.selectedFine.set(res.data);
        this.paymentAmount = Number(res.data.remainingAmount);
        this.paymentMethod = res.data.paymentMethod ?? 'CASH';
        this.paymentNotes = '';
      },
      error: () => {
        this.dongChiTiet();
      },
    });
  }

  tenTrangThai(status: FineStatus): string {
    const labels: Record<FineStatus, string> = {
      UNPAID: 'Chưa thanh toán',
      PARTIALLY_PAID: 'Thanh toán một phần',
      PAID: 'Đã thanh toán',
      WAIVED: 'Đã miễn',
    };

    return labels[status] ?? status;
  }

  classTrangThai(status: FineStatus): string {
    const classes: Record<FineStatus, string> = {
      UNPAID: 'status-unpaid',
      PARTIALLY_PAID: 'status-partial',
      PAID: 'status-paid',
      WAIVED: 'status-waived',
    };

    return classes[status] ?? '';
  }

  tenPhuongThuc(method?: PaymentMethod | null): string {
    if (!method) return '—';

    const labels: Record<PaymentMethod, string> = {
      CASH: 'Tiền mặt',
      BANK_TRANSFER: 'Chuyển khoản',
      EWALLET: 'Ví điện tử',
    };

    return labels[method] ?? method;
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
