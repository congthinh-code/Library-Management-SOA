import { Component, DestroyRef, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription, finalize, timeout } from 'rxjs';
import { ReaderPortalService } from '../core/services/reader-portal.service';
import { BookCopyService } from '../core/services/book-copy.service';
import { BookCopyItem, PagedResponse, extractCatalogError } from '../core/models/catalog.model';
import { LoanItem, LoanDetailItem, LoanDetailStatus, RenewalRequest, Reservation, Violation, Fine } from '../core/models/circulation.model';

type View = 'loans' | 'renewals' | 'reservations' | 'violations' | 'fines';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './hoatdongdocgia.html',
  styleUrls: ['../features/books/catalog-ui.css', './hoatdongdocgia.css'],
})
export class HoatDongDocGia implements OnInit {
  private readonly api = inject(ReaderPortalService);
  private readonly catalog = inject(BookCopyService);
  private readonly destroyRef = inject(DestroyRef);
  readonly view = inject(ActivatedRoute).snapshot.data['view'] as View;
  readonly title = {
    loans: 'Sách đang mượn và lịch sử',
    renewals: 'Yêu cầu gia hạn của tôi',
    reservations: 'Sách đặt trước của tôi',
    violations: 'Vi phạm của tôi',
    fines: 'Khoản phạt của tôi',
  }[this.view];

  readonly loans = signal<LoanItem[]>([]);
  readonly renewals = signal<RenewalRequest[]>([]);
  readonly reservations = signal<Reservation[]>([]);
  readonly violations = signal<Violation[]>([]);
  readonly fines = signal<Fine[]>([]);
  readonly copies = signal<BookCopyItem[]>([]);
  readonly bookNames = computed(() => new Map(this.copies().map(c => [String(c.bookId), c.bookTitle])));
  readonly copyCodes = computed(() => new Map(this.copies().map(c => [String(c.id), c.copyCode])));
  readonly page = signal(1);
  readonly total = signal(0);
  readonly totalPages = signal(1);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly busy = signal(false);
  readonly selected = signal<LoanDetailItem | null>(null);
  readonly cancelTarget = signal<Reservation | null>(null);
  readonly formError = signal('');
  filter: LoanDetailStatus | '' = '';
  requestedDate = '';
  reason = '';
  private request?: Subscription;

  ngOnInit(): void {
    if (['loans', 'renewals', 'reservations', 'violations'].includes(this.view)) {
      this.catalog.findAll().pipe(timeout({ first: 12000 }), takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: result => this.copies.set(result.data ?? []), error: () => {} });
    }
    this.load();
  }

  load(): void {
    const p = this.page();
    switch (this.view) {
      case 'loans': this.fetch(this.api.loans(p, this.filter), rows => this.loans.set(rows)); break;
      case 'renewals': this.fetch(this.api.renewals(p), rows => this.renewals.set(rows)); break;
      case 'reservations': this.fetch(this.api.reservations(p), rows => this.reservations.set(rows)); break;
      case 'violations': this.fetch(this.api.violations(p), rows => this.violations.set(rows)); break;
      case 'fines': this.fetch(this.api.fines(p), rows => this.fines.set(rows)); break;
    }
  }

  private fetch<T>(req: Observable<PagedResponse<T>>, update: (rows: T[]) => void): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    update([]);
    this.request = req.pipe(timeout({ first: 15000 }), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          update(result.data ?? []);
          this.total.set(result.meta.total);
          this.totalPages.set(Math.max(1, result.meta.totalPages));
          this.loading.set(false);
          if (this.page() > this.totalPages()) this.go(this.totalPages());
        },
        error: e => {
          this.total.set(0);
          this.totalPages.set(1);
          this.error.set(extractCatalogError(e, 'Không tải được dữ liệu. Vui lòng thử lại.'));
          this.loading.set(false);
        }
      });
  }

  go(page: number): void {
    if (page >= 1 && page <= this.totalPages()) { this.page.set(page); this.load(); }
  }

  changeFilter(): void { this.page.set(1); this.load(); }

  bookName(id: string | undefined | null): string {
    return id ? this.bookNames().get(String(id)) || 'Sách #' + id : '—';
  }
  copyCode(id: string | undefined | null): string {
    return id ? this.copyCodes().get(String(id)) || '#' + id : '—';
  }

  label(value: string | null | undefined): string {
    const labels: Record<string, string> = {
      BORROWED: 'Đang mượn', OVERDUE: 'Quá hạn', RETURNED: 'Đã trả', LOST: 'Mất sách',
      PENDING: 'Chờ xử lý', APPROVED: 'Đã duyệt', REJECTED: 'Từ chối',
      READY_FOR_PICKUP: 'Sẵn sàng nhận sách', FULFILLED: 'Đã nhận sách',
      CANCELLED: 'Đã hủy', EXPIRED: 'Hết hạn',
      OPEN: 'Chưa xử lý', RESOLVED: 'Đã xử lý', WAIVED: 'Được miễn',
      DAMAGED_BOOK: 'Hư hỏng sách', LOST_BOOK: 'Mất sách', OTHER: 'Khác',
      UNPAID: 'Chưa thanh toán', PARTIALLY_PAID: 'Thanh toán một phần', PAID: 'Đã thanh toán',
    };
    return value ? labels[value] ?? value : '—';
  }

  detailStatus(d: LoanDetailItem): string {
    return d.isOverdue && d.status === 'BORROWED' ? 'OVERDUE' : d.status;
  }

  canRenew(d: LoanDetailItem): boolean {
    return ['BORROWED', 'OVERDUE'].includes(d.status) && !d.returnDate &&
      !(d.renewalRequests ?? []).some(r => (r as {status?: string}).status === 'PENDING');
  }

  openRenew(d: LoanDetailItem): void {
    this.selected.set(d);
    this.requestedDate = '';
    this.reason = '';
    this.formError.set('');
  }

  closeForm(): void {
    if (!this.busy()) { this.selected.set(null); this.cancelTarget.set(null); this.formError.set(''); }
  }

  minDate(d: LoanDetailItem): string {
    const date = new Date(d.dueDate);
    date.setDate(date.getDate() + 1);
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
  }

  submitRenew(): void {
    const detail = this.selected();
    if (!detail || this.busy()) return;
    const due = new Date(this.requestedDate + 'T23:59:59');
    if (!this.requestedDate || !Number.isFinite(due.getTime()) || this.requestedDate < this.minDate(detail) || due <= new Date(detail.dueDate)) {
      this.formError.set('Chọn ngày trả mong muốn sau ngày đến hạn hiện tại.');
      return;
    }
    this.mutate(this.api.requestRenewal(detail.id, due.toISOString(), this.reason), 'Đã gửi yêu cầu gia hạn. Theo dõi kết quả ở mục Yêu cầu gia hạn.');
  }

  confirmCancel(r: Reservation): void {
    this.cancelTarget.set(r); this.formError.set('');
  }
  submitCancel(): void {
    const r = this.cancelTarget();
    if (r && !this.busy()) this.mutate(this.api.cancelReservation(r.id), 'Đã hủy yêu cầu đặt trước.');
  }

  private mutate(req: Observable<unknown>, notice: string): void {
    if (this.busy()) return;
    this.busy.set(true); this.formError.set(''); this.message.set('');
    req.pipe(timeout({ first: 18000 }), takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false)))
      .subscribe({
        next: () => {
          this.selected.set(null); this.cancelTarget.set(null);
          this.message.set(notice); this.load();
        },
        error: e => this.formError.set(extractCatalogError(e, 'Thao tác chưa được xác nhận. Làm mới danh sách để kiểm tra trước khi thử lại.'))
      });
  }
}
