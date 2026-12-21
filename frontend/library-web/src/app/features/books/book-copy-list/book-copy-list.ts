import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, map, throwError } from 'rxjs';

import { BookService } from '../../../core/services/book.service';
import { BookCopyService } from '../../../core/services/book-copy.service';

import {
  BookCopyItem,
  BookCopyStatus,
  BookItem,
  extractCatalogError,
} from '../../../core/models/catalog.model';

import { StatusBadge } from '../../../shared/components/status-badge/status-badge';
import { ToastBanner } from '../../../shared/components/toast-banner/toast-banner';

@Component({
  selector: 'app-book-copy-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, StatusBadge, ToastBanner],
  templateUrl: './book-copy-list.html',
  styleUrls: ['../catalog-ui.css', './book-copy-list.css'],
})
export class BookCopyList implements OnInit {
  books = signal<BookItem[]>([]);
  copies = signal<BookCopyItem[]>([]);
  loading = signal(false);
  saving = signal(false);
  error = signal('');
  modalError = signal('');
  toastMsg = signal('');
  toastType = signal<'success' | 'error'>('success');

  search = '';
  selectedBookId = '';
  selectedStatus = '';
  hienModal = false;

  // Trạng thái đang xóa
  deletingId = signal<string | null>(null);

  form: { bookId: string; copyCode: string; status: BookCopyStatus } = {
    bookId: '',
    copyCode: '',
    status: 'AVAILABLE',
  };

  constructor(
    private readonly bookService: BookService,
    readonly copyService: BookCopyService,
  ) {}

  ngOnInit(): void {
    this.bookService.findAll(1, 100).subscribe({
      next: (res) => {
        this.books.set(res.data ?? []);
        this.tai();
      },
      error: (err) => {
        this.error.set(
          extractCatalogError(err, 'Không tải được danh sách đầu sách.'),
        );
        this.tai();
      },
    });
  }

  moModal(): void {
    this.form = {
      bookId: this.selectedBookId || '',
      copyCode: '',
      status: 'AVAILABLE',
    };

    this.modalError.set('');
    this.hienModal = true;
  }

  // Lấy toàn bộ bản sao từ database
  tai(): void {
    this.error.set('');
    this.loading.set(true);

    const request$ = this.selectedBookId
      ? this.copyService.findByBook(this.selectedBookId).pipe(map((res) => res.data ?? []))
      : this.copyService.findAll().pipe(
          map((res) => res.data ?? []),
          catchError((err) => {
            if (err?.status === 404 && this.books().length > 0) {
              return this.copyService.findAllAcrossBooks(this.books());
            }
            return throwError(() => err);
          }),
        );

    request$.subscribe({
      next: (allCopies) => {
        const kw = this.search.trim().toLowerCase();

        const list = allCopies.filter((copy) => {
          const matchKw =
            !kw ||
            copy.copyCode.toLowerCase().includes(kw) ||
            this.tenSach(copy).toLowerCase().includes(kw);

          const matchBook =
            !this.selectedBookId || copy.bookId === this.selectedBookId;

          const matchStatus =
            !this.selectedStatus || copy.status === this.selectedStatus;

          return matchKw && matchBook && matchStatus;
        });

        this.copies.set(list);
        this.loading.set(false);
      },
      error: (err) => {
        if (err?.status === 404) {
          this.error.set(
            'Không tải được danh sách bản sao sách từ máy chủ.',
          );
        } else {
          this.error.set(
            extractCatalogError(err, 'Không tải được danh sách bản sao sách.'),
          );
        }
        this.copies.set([]);
        this.loading.set(false);
      },
    });
  }

  lamMoi(): void {
    this.search = '';
    this.selectedBookId = '';
    this.selectedStatus = '';
    this.tai();
  }

  tenSach(copy: BookCopyItem): string {
    if (copy.bookTitle) return copy.bookTitle;

    return (
      this.books().find((book) => book.id === copy.bookId)?.title ??
      `Đầu sách #${copy.bookId}`
    );
  }

  // Thêm bản sao
  tao(): void {
    this.modalError.set('');

    const code = this.form.copyCode.trim();

    if (!this.form.bookId) {
      this.modalError.set('Vui lòng chọn đầu sách.');
      return;
    }

    if (!code) {
      this.modalError.set('Mã bản sao không được để trống.');
      return;
    }

    const title = this.books().find(
      (book) => book.id === this.form.bookId,
    )?.title;

    this.saving.set(true);

    this.copyService
      .create(
        this.form.bookId,
        { copyCode: code, status: this.form.status },
        title,
      )
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.hienModal = false;
          this.toastType.set('success');
          this.toastMsg.set('Đã thêm bản sao mới thành công.');
          this.tai();
        },
        error: (err) => {
          this.modalError.set(
            err?.status === 404
              ? 'Không thể thêm bản sao sách lúc này. Vui lòng thử lại sau.'
              : extractCatalogError(err, 'Không thể thêm bản sao.'),
          );
          this.saving.set(false);
        },
      });
  }

  // Cập nhật trạng thái
  doiTrangThai(copy: BookCopyItem, status: BookCopyStatus): void {
    this.copyService.updateStatus(copy.id, status).subscribe({
      next: () => {
        this.toastType.set('success');
        this.toastMsg.set('Đã cập nhật trạng thái bản sao.');
        this.tai();
      },
      error: (err) => {
        this.toastType.set('error');
        this.toastMsg.set(
          extractCatalogError(err, 'Không thể cập nhật trạng thái.'),
        );
      },
    });
  }

  // Xóa bản sao
  xoa(copy: BookCopyItem): void {
    const dongY = confirm(
      `Bạn có chắc chắn muốn xóa bản sao "${copy.copyCode}" không?`,
    );

    if (!dongY) {
      return;
    }

    this.deletingId.set(copy.id);

    this.copyService.delete(copy.id).subscribe({
      next: (res) => {
        this.deletingId.set(null);
        this.toastType.set('success');
        this.toastMsg.set(res.message || 'Xóa bản sao thành công.');
        this.tai();
      },
      error: (err) => {
        this.deletingId.set(null);
        this.toastType.set('error');
        this.toastMsg.set(
          extractCatalogError(err, 'Không thể xóa bản sao.'),
        );
      },
    });
  }
}
