
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { CirculationService } from '../../../core/services/circulation.service';
import {
  Reservation,
  ReservationStatus,
} from '../../../core/models/circulation.model';

@Component({
  selector: 'app-reservation-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './reservation-list.html',
  styleUrls: ['./reservation-list.css', '../../books/catalog-ui.css'],
})
export class ReservationList implements OnInit {
  reservations = signal<Reservation[]>([]);
  loading = signal(false);
  detailLoading = signal(false);
  processing = signal(false);

  error = signal('');
  success = signal('');

  page = signal(1);
  limit = 10;
  total = signal(0);
  totalPages = signal(0);

  selectedStatus: ReservationStatus | '' = '';
  selectedReaderId = '';
  selectedBookId = '';

  selectedReservation = signal<Reservation | null>(null);
  cancelNotes = '';

  constructor(
    private readonly circulationService: CirculationService,
  ) {}

  ngOnInit(): void {
    this.taiDanhSach();
  }

  taiDanhSach(): void {
    this.loading.set(true);
    this.error.set('');

    this.circulationService.findAllReservations({
      page: this.page(),
      limit: this.limit,
      status: this.selectedStatus || undefined,
      readerId: this.selectedReaderId
        ? Number(this.selectedReaderId)
        : undefined,
      bookId: this.selectedBookId.trim() || undefined,
    }).subscribe({
      next: (res) => {
        this.reservations.set(res.data ?? []);
        this.total.set(res.meta?.total ?? 0);
        this.totalPages.set(res.meta?.totalPages ?? 0);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(this.layThongBaoLoi(
          err,
          'Không tải được danh sách đặt trước.',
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
    this.selectedBookId = '';
    this.page.set(1);
    this.dongChiTiet();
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

  moChiTiet(item: Reservation): void {
    this.selectedReservation.set(item);
    this.cancelNotes = '';
    this.error.set('');
    this.detailLoading.set(true);

    this.circulationService.findOneReservation(item.id).subscribe({
      next: (res) => {
        this.selectedReservation.set(res.data);
        this.detailLoading.set(false);
      },
      error: (err) => {
        this.error.set(this.layThongBaoLoi(
          err,
          'Không tải được chi tiết phiếu đặt trước.',
        ));
        this.detailLoading.set(false);
      },
    });
  }

  dongChiTiet(): void {
    this.selectedReservation.set(null);
    this.cancelNotes = '';
    this.detailLoading.set(false);
  }

  coTheHuy(status: ReservationStatus): boolean {
    return status === 'PENDING' || status === 'READY_FOR_PICKUP';
  }

  huyDatTruoc(): void {
    const item = this.selectedReservation();

    if (!item || !this.coTheHuy(item.status) || this.processing()) {
      return;
    }

    this.processing.set(true);
    this.error.set('');

    this.circulationService.cancelReservation(item.id, {
      notes: this.cancelNotes.trim() || undefined,
    }).subscribe({
      next: () => {
        this.processing.set(false);
        this.success.set(
          `Đã hủy phiếu đặt trước ${item.reservationCode}.`,
        );
        this.dongChiTiet();
        this.taiDanhSach();
      },
      error: (err) => {
        this.error.set(this.layThongBaoLoi(
          err,
          'Không thể hủy phiếu đặt trước.',
        ));
        this.processing.set(false);
      },
    });
  }

  tenTrangThai(status: ReservationStatus): string {
    const labels: Record<ReservationStatus, string> = {
      PENDING: 'Đang chờ',
      READY_FOR_PICKUP: 'Chờ nhận sách',
      FULFILLED: 'Đã hoàn tất',
      CANCELLED: 'Đã hủy',
      EXPIRED: 'Hết hạn',
    };

    return labels[status] ?? status;
  }

  classTrangThai(status: ReservationStatus): string {
    const classes: Record<ReservationStatus, string> = {
      PENDING: 'status-pending',
      READY_FOR_PICKUP: 'status-ready',
      FULFILLED: 'status-fulfilled',
      CANCELLED: 'status-cancelled',
      EXPIRED: 'status-expired',
    };

    return classes[status] ?? '';
  }

  dinhDangNgay(value?: string | null): string {
    if (!value) return '—';

    return new Date(value).toLocaleString('vi-VN');
  }

  private layThongBaoLoi(err: any, fallback: string): string {
    const message = err?.error?.message;

    return Array.isArray(message)
      ? message.join(', ')
      : message || fallback;
  }
}
