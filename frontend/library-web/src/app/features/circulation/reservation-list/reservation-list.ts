
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { timeout, finalize, Subscription } from 'rxjs';
import { BookCopyService } from '../../../core/services/book-copy.service';
import { BookCopyItem } from '../../../core/models/catalog.model';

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
  copies = signal<BookCopyItem[]>([]);
  copiesLoading = signal(false);
  copyError = signal('');
  selectedCopyId = '';
  private detailRequest?: Subscription;
  private copyRequest?: Subscription;

  constructor(
    private readonly circulationService: CirculationService,
    private readonly bookCopyService: BookCopyService,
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
    if (this.processing()) return;
    this.detailRequest?.unsubscribe();
    this.copyRequest?.unsubscribe();
    this.selectedReservation.set(item);
    this.cancelNotes = '';
    this.copies.set([]);
    this.selectedCopyId = '';
    this.copyError.set('');
    this.copiesLoading.set(false);
    this.error.set('');
    this.detailLoading.set(true);

    this.detailRequest = this.circulationService.findOneReservation(item.id).pipe(timeout({ first: 12000 })).subscribe({
      next: (res) => {
        this.selectedReservation.set(res.data);
        this.detailLoading.set(false);
        if (this.coTheHuy(res.data.status)) this.taiBanSao(res.data);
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
    if (this.processing()) return;
    this.detailRequest?.unsubscribe();
    this.copyRequest?.unsubscribe();
    this.selectedReservation.set(null);
    this.copies.set([]);
    this.selectedCopyId = '';
    this.copiesLoading.set(false);
    this.cancelNotes = '';
    this.detailLoading.set(false);
  }

  coTheHuy(status: ReservationStatus): boolean {
    return status === 'PENDING' || status === 'READY_FOR_PICKUP';
  }

  private taiBanSao(item: Reservation): void {
    this.copyRequest?.unsubscribe();
    this.copiesLoading.set(true);
    this.copyError.set('');
    this.copyRequest = this.bookCopyService.findByBook(item.bookId)
      .pipe(timeout({ first: 12000 }), finalize(() => this.copiesLoading.set(false)))
      .subscribe({
        next: res => {
          const copies = (res.data ?? []).filter(c =>
            item.status === 'READY_FOR_PICKUP'
              ? String(c.id) === String(item.bookCopyId) && (c.status === 'AVAILABLE' || String(c.status) === 'RESERVED')
              : c.status === 'AVAILABLE'
          );
          this.copies.set(copies);
          this.selectedCopyId = copies.length === 1 ? String(copies[0].id) : '';
        },
        error: err => this.copyError.set(this.layThongBaoLoi(err, 'Không tải được bản sao. Vui lòng mở lại chi tiết.')),
      });
  }

  xacNhanGiao(): void {
    const item = this.selectedReservation();
    if (!item || !this.coTheHuy(item.status) || this.processing() || this.detailLoading() ||
      this.copiesLoading() || !this.copies().some(c => String(c.id) === this.selectedCopyId)) return;
    if (!window.confirm('Xác nhận đã giao bản sao sách cho độc giả và tạo phiếu mượn?')) return;
    this.processing.set(true);
    this.error.set('');
    this.success.set('');
    this.circulationService.fulfillBorrowRequest(item.id, this.selectedCopyId)
      .pipe(timeout({ first: 15000 })).subscribe({
        next: res => {
          this.processing.set(false);
          this.success.set('Đã giao sách và tạo phiếu mượn ' + (res.data?.loanCode ?? '') + '.');
          this.dongChiTiet();
          this.taiDanhSach();
        },
        error: err => {
          this.processing.set(false);
          this.error.set(this.layThongBaoLoi(err, 'Chưa xác nhận được giao sách. Kiểm tra lại danh sách trước khi thử lại.'));
          this.selectedCopyId = '';
          this.copies.set([]);
          this.copyError.set('Đóng rồi mở lại chi tiết để kiểm tra trạng thái mới nhất.');
        },
      });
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
