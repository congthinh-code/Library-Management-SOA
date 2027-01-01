import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ReaderPortalService } from '../core/services/reader-portal.service';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, timeout, finalize } from 'rxjs';

import { BookService } from '../core/services/book.service';
import { BookCopyService } from '../core/services/book-copy.service';
import { CategoryService } from '../core/services/category.service';
import {
  BookItem, BookCopyItem, CategoryItem, extractCatalogError
} from '../core/models/catalog.model';

@Component({
  selector: 'app-tra-cuu-sach',
  standalone: true,
  imports: [FormsModule, RouterLink],
  styleUrls: [
    '../features/books/catalog-ui.css',
    '../features/books/book-list/book-list.css'
  ],
  styles: [`
    .borrow-feedback { display: grid; gap: 10px; padding: 14px 16px; border: 1px solid #f2d1d1; background: #fff5f5; color: #a63333; border-radius: 8px; line-height: 1.5; }
    .borrow-feedback.is-info { background: #edf5ff; border-color: #d5e4f7; color: #245781; }
    .borrow-feedback a { color: #17365d; font-weight: 650; text-decoration: underline; justify-self: start; }
    .reserve-notice {
      background: #edf4ff;
      border: 1px solid #c7dcfa;
      color: #245b9e;
      padding: 14px 16px;
      border-radius: 8px;
    }
    .detail-modal { width: min(680px, 100%); max-height: 85vh; overflow-y: auto; }
    .detail-info { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .detail-info div { padding: 12px; border-radius: 8px; background: #f5f7fa; overflow-wrap: anywhere; }
    .detail-info small { display: block; color: #718096; margin-bottom: 5px; }
    .detail-info strong { color: #17365d; }
    .description { line-height: 1.6; color: #475569; overflow-wrap: anywhere; }
    .detail-modal h3 { color: #17365d; margin-bottom: 0; }
    @media (max-width: 540px) {
      .detail-info { grid-template-columns: 1fr; }
      .modal.detail-modal { padding: 16px; box-sizing: border-box; }
    }
  `],
  template: `
    <div class="page">
      <header class="page-head">
        <div>
          <div class="crumb">ĐỘC GIẢ <span>/</span> TRA CỨU SÁCH</div>
          <h1>Tra cứu sách</h1>
          <p class="sub">Tìm kiếm đầu sách và xem các bản sao đang sẵn sàng cho mượn.</p>
        </div>
      </header>

      <section class="panel">
        <div class="panel-top">
          <h2>Danh sách đầu sách</h2>
          <span class="count">{{ total() }} đầu sách</span>
        </div>

        <div class="tools">
          <input class="search-input"
            [(ngModel)]="search"
            (keyup.enter)="timKiem()"
            placeholder="Tìm theo tên sách, ISBN hoặc tên tác giả..."
            aria-label="Tìm kiếm sách">
          <select [(ngModel)]="categoryId" (change)="timKiem()" aria-label="Danh mục sách">
            <option value="">Tất cả danh mục</option>
            @for (cat of categories(); track cat.id) {
              <option [value]="cat.id">{{ cat.name }}</option>
            }
          </select>
          <button type="button" class="btn-primary" (click)="timKiem()">Tìm kiếm</button>
          <button type="button" class="btn-secondary" (click)="lamMoi()">Làm mới</button>
        </div>

        @if (loiDanhMuc()) {
          <p class="alert err" role="alert">{{ loiDanhMuc() }}</p>
        }
        @if (loi()) {
          <p class="alert err" role="alert">{{ loi() }}</p>
        }
        @if (loiBanSao()) {
          <p class="alert err" role="alert">{{ loiBanSao() }}</p>
        }

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>MÃ</th>
                <th>TÊN ĐẦU SÁCH</th>
                <th>ISBN</th>
                <th>DANH MỤC</th>
                <th>NHÀ XUẤT BẢN</th>
                <th>NĂM XB</th>
                <th>TÌNH TRẠNG</th>
                <th class="center">CHI TIẾT</th>
              </tr>
            </thead>
            <tbody>
              @if (loading()) {
                <tr><td colspan="8" class="state">Đang tải danh sách sách...</td></tr>
              } @else if (loi()) {
                <tr><td colspan="8" class="state">Không thể tải danh sách sách.</td></tr>
              } @else if (!books().length) {
                <tr><td colspan="8" class="state">Không tìm thấy đầu sách phù hợp.</td></tr>
              } @else {
                @for (book of books(); track book.id) {
                  <tr>
                    <td class="muted">#{{ book.id }}</td>
                    <td>
                      <strong class="title-link">{{ book.title }}</strong>
                      <div class="desc">{{ book.description || '' }}</div>
                    </td>
                    <td class="muted">{{ book.isbn || '—' }}</td>
                    <td><span class="tag">{{ book.category?.name || 'Chưa phân loại' }}</span></td>
                    <td>{{ book.publisher || '—' }}</td>
                    <td>{{ book.publishedYear ?? '—' }}</td>
                    <td>
                      @if (loadingCopies()) {
                        <span class="muted">Đang kiểm tra...</span>
                      } @else if (loiBanSao()) {
                        <span class="muted">Chưa xác định</span>
                      } @else if (summary().get(book.id.toString()); as s) {
                        @if (s.available > 0) {
                          <span class="avail-pill ok">Còn {{ s.available }}/{{ s.total }} bản</span>
                        } @else {
                          <span class="avail-pill busy">Chưa có bản sẵn sàng (0/{{ s.total }})</span>
                        }
                      } @else {
                        <span class="avail-pill none">Chưa có bản sao</span>
                      }
                    </td>
                    <td class="center">
                      <button type="button" class="btn-sm btn-info" (click)="xemChiTiet(book)">
                        Chi tiết
                      </button>
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>

        <div class="pager">
          <span>Trang <strong>{{ page() }}</strong> / {{ totalPages() }} (Tổng {{ total() }} đầu sách)</span>
          <div class="pager-btns">
            <button class="btn-secondary" type="button"
              [disabled]="loading() || page() <= 1" (click)="doiTrang(page() - 1)">Trang trước</button>
            <button class="btn-secondary" type="button"
              [disabled]="loading() || page() >= totalPages()" (click)="doiTrang(page() + 1)">Trang sau</button>
          </div>
        </div>
      </section>

      @if (selectedBook(); as book) {
        <div class="shade" (click)="dongChiTiet()">
          <section class="modal detail-modal" role="dialog" aria-modal="true"
            aria-labelledby="detail-title" (click)="$event.stopPropagation()"
            (keydown.escape)="dongChiTiet()">
            <div class="modal-head">
              <h2 id="detail-title">{{ book.title }}</h2>
              <button type="button" class="btn-close" aria-label="Đóng chi tiết" (click)="dongChiTiet()">×</button>
            </div>

            <div class="detail-info">
              <div><small>ISBN</small><strong>{{ book.isbn || '—' }}</strong></div>
              <div><small>Danh mục</small><strong>{{ book.category?.name || 'Chưa phân loại' }}</strong></div>
              <div><small>Nhà xuất bản</small><strong>{{ book.publisher || '—' }}</strong></div>
              <div><small>Năm xuất bản</small><strong>{{ book.publishedYear ?? '—' }}</strong></div>
            </div>
            <div class="description">{{ book.description || 'Chưa có mô tả.' }}</div>

            <h3>Bản sao có thể mượn</h3>
            @if (loadingCopies()) {
              <p class="muted">Đang kiểm tra bản sao...</p>
            } @else if (loiBanSao()) {
              <p class="alert err">Chưa kiểm tra được tình trạng bản sao.</p>
            } @else if (!availableCopies().length) {
              <p class="muted">Hiện không có bản sao sẵn sàng.</p>
            } @else {
              <div class="table-wrap">
                <table>
                  <thead><tr><th>MÃ BẢN SAO</th><th>TRẠNG THÁI</th></tr></thead>
                  <tbody>
                    @for (copy of availableCopies(); track copy.id) {
                      <tr>
                        <td><strong>{{ copy.copyCode }}</strong></td>
                        <td><span class="avail-pill ok">Sẵn sàng</span></td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }

            @if (reserveMessage()) {
              <p role="status" style="color:#168052">{{ reserveMessage() }} <a routerLink="/dat-truoc-cua-toi">Xem yêu cầu</a></p>
            }
            @if (reserveError()) {
              <div class="borrow-feedback" [class.is-info]="reservationFeedback().blocked"
                [attr.role]="reservationFeedback().blocked ? 'status' : 'alert'">
                <span>{{ reservationFeedback().message }}</span>
                @if (reservationFeedback().blocked) {
                  <a [routerLink]="reservationFeedback().route">{{ reservationFeedback().label }}</a>
                }
              </div>
            }
            @if (canBorrow(book) && !reserveMessage() && !reservationFeedback().blocked) {
              <p class="muted">Đăng ký trước, sau đó đến thư viện nhận sách. Thủ thư sẽ xác nhận giao sách.</p>
            }
            @if (canReserve(book) && !reservationFeedback().blocked) {
              <p class="muted">Sách hiện không còn bản sao sẵn sàng. Bạn có thể đặt trước để chờ sách được trả.</p>
            }
            <div class="modal-foot">
              @if (canBorrow(book) && !reservationFeedback().blocked) {
                <button type="button" class="btn-primary" [disabled]="reserveBusy() || !!reserveMessage()" (click)="dangKyMuon(book)">{{ reserveBusy() ? 'Đang gửi...' : 'Đăng ký mượn sách' }}</button>
              }
              @if (canReserve(book) && !reservationFeedback().blocked) {
                <button type="button" class="btn-primary" [disabled]="reserveBusy() || !!reserveMessage()" (click)="datTruoc(book)">{{ reserveBusy() ? 'Đang gửi...' : 'Đặt trước sách' }}</button>
              }
              <button type="button" class="btn-secondary" (click)="dongChiTiet()">Đóng</button>
            </div>
          </section>
        </div>
      }
    </div>
  `
})
export class TraCuuSach implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private bookRequest?: Subscription;
  private copyRequest?: Subscription;

  readonly reserveBusy = signal(false);
  readonly reserveMessage = signal('');
  readonly reserveError = signal('');
  readonly reservationFeedback = computed(() => {
    const raw = this.reserveError();
    const msg = raw.toLocaleLowerCase('vi');
    if (msg.includes('đã có yêu cầu đặt trước') || msg.includes('đã đăng ký') || msg.includes('đã gửi yêu cầu')) {
      const message = msg.includes('ready_for_pickup')
        ? 'Sách của bạn đã sẵn sàng. Vui lòng xem thời hạn nhận sách tại thư viện.'
        : msg.includes('pending')
          ? 'Bạn đã đăng ký cuốn sách này. Yêu cầu đang chờ thủ thư xác nhận.'
          : 'Bạn đã gửi yêu cầu cho cuốn sách này. Vui lòng theo dõi trạng thái yêu cầu.';
      return { message, blocked: true, route: '/dat-truoc-cua-toi', label: 'Xem yêu cầu của tôi' };
    }
    if (msg.includes('đang mượn') || msg.includes('đã mượn sách này') || msg.includes('đã mượn cuốn sách này')) {
      return { message: 'Bạn đang mượn cuốn sách này. Vui lòng trả sách trước khi đăng ký lại.', blocked: true, route: '/sach-dang-muon', label: 'Xem sách đang mượn' };
    }
    if (msg.includes('khoản phạt') && msg.includes('chưa thanh toán')) {
      return { message: 'Bạn còn khoản phạt chưa thanh toán. Vui lòng thanh toán trước khi đăng ký mượn sách.', blocked: false, route: '', label: '' };
    }
    return { message: raw, blocked: false, route: '', label: '' };
  });
  readonly reserveWarning = signal(false);
  private readonly portal = inject(ReaderPortalService);

  readonly books = signal<BookItem[]>([]);
  readonly categories = signal<CategoryItem[]>([]);
  readonly copies = signal<BookCopyItem[]>([]);
  readonly selectedBook = signal<BookItem | null>(null);
  readonly loading = signal(false);
  readonly loadingCopies = signal(false);
  readonly loi = signal('');
  readonly loiBanSao = signal('');
  readonly loiDanhMuc = signal('');
  readonly page = signal(1);
  readonly total = signal(0);
  readonly totalPages = signal(1);
  readonly limit = 10;

  search = '';
  categoryId = '';

  readonly summary = computed(() => {
    const result = new Map<string, { total: number; available: number }>();
    for (const copy of this.copies()) {
      const id = String(copy.bookId);
      const item = result.get(id) ?? { total: 0, available: 0 };
      item.total++;
      if (copy.status === 'AVAILABLE') item.available++;
      result.set(id, item);
    }
    return result;
  });

  readonly availableCopies = computed(() => {
    const id = this.selectedBook()?.id;
    return this.copies().filter(copy =>
      id !== undefined && String(copy.bookId) === String(id) && copy.status === 'AVAILABLE'
    );
  });

  constructor(
    private readonly bookService: BookService,
    private readonly copyService: BookCopyService,
    private readonly categoryService: CategoryService
  ) {}

  ngOnInit(): void {
    this.taiDanhMuc();
    this.tai();
  }

  private taiDanhMuc(): void {
    this.loiDanhMuc.set('');
    this.categoryService.findAll(1, 100).pipe(
      timeout({ first: 15000 }), takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: res => this.categories.set(res.data ?? []),
      error: () => this.loiDanhMuc.set('Không tải được danh mục; bạn vẫn có thể tìm sách.')
    });
  }

  tai(): void {
    this.bookRequest?.unsubscribe();
    this.copyRequest?.unsubscribe();
    this.loading.set(true);
    this.loadingCopies.set(true);
    this.loi.set('');
    this.loiBanSao.set('');
    this.copies.set([]);

    this.bookRequest = this.bookService
      .findAll(this.page(), this.limit, this.search, this.categoryId)
      .pipe(timeout({ first: 15000 }), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.books.set(res.data ?? []);
          this.total.set(res.meta?.total ?? 0);
          this.totalPages.set(Math.max(1, res.meta?.totalPages ?? 1));
          this.loading.set(false);
        },
        error: err => {
          this.books.set([]);
          this.total.set(0);
          this.totalPages.set(1);
          this.loi.set(extractCatalogError(err, 'Không tải được danh sách sách. Vui lòng thử lại.'));
          this.loading.set(false);
        }
      });

    this.copyRequest = this.copyService.findAll()
      .pipe(timeout({ first: 15000 }), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.copies.set(res.data ?? []);
          this.loadingCopies.set(false);
        },
        error: err => {
          this.loiBanSao.set(extractCatalogError(err, 'Không kiểm tra được tình trạng bản sao.'));
          this.loadingCopies.set(false);
        }
      });
  }

  timKiem(): void {
    this.page.set(1);
    this.tai();
  }

  lamMoi(): void {
    this.search = '';
    this.categoryId = '';
    this.page.set(1);
    this.taiDanhMuc();
    this.tai();
  }

  doiTrang(next: number): void {
    if (next < 1 || next > this.totalPages()) return;
    this.page.set(next);
    this.tai();
  }

  xemChiTiet(book: BookItem): void {
    this.reserveMessage.set('');
    this.reserveError.set('');
    this.selectedBook.set(book);
  }

  canReserve(book: BookItem): boolean {
    const copies = this.summary().get(String(book.id));
    return !this.loadingCopies() && !this.loiBanSao() && !!copies && copies.total > 0 && copies.available === 0;
  }

  canBorrow(book: BookItem): boolean {
    return !this.loadingCopies() && !this.loiBanSao() &&
      (this.summary().get(String(book.id))?.available ?? 0) > 0;
  }

  dangKyMuon(book: BookItem): void {
    if (!this.canBorrow(book) || this.reserveBusy() || this.reserveMessage()) return;
    this.reserveBusy.set(true);
    this.reserveError.set('');
    this.portal.requestBorrow(book.id).pipe(
      timeout({ first: 18000 }), takeUntilDestroyed(this.destroyRef), finalize(() => this.reserveBusy.set(false))
    ).subscribe({
      next: res => this.reserveMessage.set(res.message || 'Đăng ký mượn thành công. Hãy đến thư viện nhận sách.'),
      error: e => {
        this.reserveWarning.set(e?.status === 409);
        this.reserveError.set(extractCatalogError(e, 'Chưa xác nhận được yêu cầu. Kiểm tra danh sách yêu cầu trước khi thử lại.'));
      },
    });
  }

  datTruoc(book: BookItem): void {
    if (!this.canReserve(book) || this.reserveBusy()) return;
    this.reserveBusy.set(true);
    this.reserveMessage.set('');
    this.reserveError.set('');
    this.portal.reserve(book.id).pipe(
      timeout({ first: 18000 }), takeUntilDestroyed(this.destroyRef), finalize(() => this.reserveBusy.set(false))
    ).subscribe({
      next: () => this.reserveMessage.set('Đã gửi yêu cầu đặt trước.'),
      error: e => {
        this.reserveWarning.set(e?.status === 409);
        this.reserveError.set(extractCatalogError(e, 'Chưa xác nhận được yêu cầu. Kiểm tra mục Đặt trước trước khi thử lại.'));
      },
    });
  }

  dongChiTiet(): void {
    if (!this.reserveBusy()) this.selectedBook.set(null);
  }
}
