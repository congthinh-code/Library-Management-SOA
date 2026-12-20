import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthorService } from '../../../core/services/author.service';
import {
  AuthorItem,
  CreateAuthorRequest,
  extractCatalogError,
} from '../../../core/models/catalog.model';
import { ToastBanner } from '../../../shared/components/toast-banner/toast-banner';

@Component({
  selector: 'app-author-list',
  standalone: true,
  imports: [CommonModule, FormsModule, ToastBanner],
  templateUrl: './author-list.html',
  styleUrls: ['../../books/catalog-ui.css', './author-list.css'],
})
export class AuthorList implements OnInit {
  authors = signal<AuthorItem[]>([]);
  loading = signal(false);
  saving = signal(false);

  error = signal('');
  modalError = signal('');
  toastMsg = signal('');
  toastType = signal<'success' | 'error'>('success');

  page = signal(1);
  limit = 10;
  total = signal(0);
  totalPages = signal(1);

  search = '';
  hienModal = false;
  editingId: string | null = null;

  form = {
    name: '',
    biography: '',
  };

  constructor(readonly authorService: AuthorService) {}

  ngOnInit(): void {
    this.tai();
  }

  moModal(): void {
    this.editingId = null;
    this.form = {
      name: '',
      biography: '',
    };
    this.modalError.set('');
    this.hienModal = true;
  }

  moSua(author: AuthorItem): void {
    this.editingId = author.id;
    this.form = {
      name: author.name,
      biography: author.biography ?? '',
    };
    this.modalError.set('');
    this.hienModal = true;
  }

  dongModal(): void {
    if (this.saving()) return;

    this.hienModal = false;
    this.editingId = null;
    this.modalError.set('');
  }

  tai(): void {
    this.loading.set(true);
    this.error.set('');

    this.authorService
      .findAll(this.page(), this.limit, this.search)
      .subscribe({
        next: (res) => {
          const danhSach = res.data ?? [];
          const tongSo = res.meta?.total ?? danhSach.length;

          this.authors.set(danhSach);
          this.total.set(tongSo);
          this.totalPages.set(
            Math.max(1, Math.ceil(tongSo / this.limit)),
          );

          this.loading.set(false);
        },
        error: (err) => {
          this.error.set(
            extractCatalogError(
              err,
              'Không tải được danh sách tác giả.',
            ),
          );
          this.loading.set(false);
        },
      });
  }

  timKiem(): void {
    this.page.set(1);
    this.tai();
  }

  lamMoi(): void {
    this.search = '';
    this.page.set(1);
    this.tai();
  }

  doiTrang(nextPage: number): void {
    if (nextPage < 1 || nextPage > this.totalPages()) {
      return;
    }

    this.page.set(nextPage);
    this.tai();
  }

  luu(): void {
    this.modalError.set('');

    const name = this.form.name.trim();

    if (!name) {
      this.modalError.set('Tên tác giả không được để trống.');
      return;
    }

    const payload: CreateAuthorRequest = {
      name,
    };

    if (this.form.biography.trim()) {
      payload.biography = this.form.biography.trim();
    }

    this.saving.set(true);

    const request = this.editingId
      ? this.authorService.update(this.editingId, payload)
      : this.authorService.create(payload);

    request.subscribe({
      next: () => {
        const isEditing = this.editingId !== null;

        this.saving.set(false);
        this.hienModal = false;
        this.editingId = null;

        this.toastType.set('success');
        this.toastMsg.set(
          isEditing
            ? 'Cập nhật thông tin tác giả thành công.'
            : 'Đã thêm tác giả mới thành công.',
        );

        if (!isEditing) {
          this.page.set(1);
        }

        this.tai();
      },
      error: (err) => {
        this.modalError.set(
          extractCatalogError(
            err,
            this.editingId
              ? 'Không thể cập nhật tác giả.'
              : 'Không thể thêm tác giả.',
          ),
        );

        this.saving.set(false);
      },
    });
  }

  xoa(author: AuthorItem): void {
    const confirmed = window.confirm(
      `Bạn có chắc chắn muốn xóa tác giả "${author.name}" không?`,
    );

    if (!confirmed) {
      return;
    }

    this.authorService.delete(author.id).subscribe({
      next: () => {
        this.toastType.set('success');
        this.toastMsg.set('Đã xóa tác giả thành công.');

        if (this.authors().length === 1 && this.page() > 1) {
          this.page.set(this.page() - 1);
        }

        this.tai();
      },
      error: (err) => {
        this.toastType.set('error');
        this.toastMsg.set(
          extractCatalogError(
            err,
            'Không thể xóa tác giả.',
          ),
        );
      },
    });
  }
}
