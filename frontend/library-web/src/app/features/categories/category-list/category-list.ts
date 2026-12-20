import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CategoryService } from '../../../core/services/category.service';
import {
  CategoryItem,
  CreateCategoryRequest,
  extractCatalogError,
} from '../../../core/models/catalog.model';
import { ConfirmDialog } from '../../../shared/components/confirm-dialog/confirm-dialog';
import { ToastBanner } from '../../../shared/components/toast-banner/toast-banner';

@Component({
  selector: 'app-category-list',
  standalone: true,
  imports: [CommonModule, FormsModule, ConfirmDialog, ToastBanner],
  templateUrl: './category-list.html',
  styleUrls: ['../../books/catalog-ui.css', './category-list.css'],
})
export class CategoryList implements OnInit {
  categories = signal<CategoryItem[]>([]);
  loading = signal(false);
  saving = signal(false);
  error = signal('');
  modalError = signal('');
  toastMsg = signal('');
  toastType = signal<'success' | 'error'>('success');
  categoryToDelete = signal<CategoryItem | null>(null);

  page = signal(1);
  limit = 10;
  total = signal(0);
  totalPages = signal(1);

  search = '';
  sortOption = 'name:asc';
  hienModal = false;
  editingId = '';

  form = { name: '', description: '' };

  constructor(private readonly categoryService: CategoryService) {}

  ngOnInit(): void {
    this.tai();
  }

  moModalTao(): void {
    this.editingId = '';
    this.form = { name: '', description: '' };
    this.modalError.set('');
    this.hienModal = true;
  }

  moModalSua(cat: CategoryItem): void {
    this.editingId = cat.id;
    this.form = { name: cat.name, description: cat.description ?? '' };
    this.modalError.set('');
    this.hienModal = true;
  }

  tai(): void {
    this.loading.set(true);
    this.error.set('');
    const [sortBy, sortOrder] = this.sortOption.split(':') as [
      'name' | 'createdAt',
      'asc' | 'desc',
    ];

    this.categoryService
      .findAll(this.page(), this.limit, this.search, sortBy, sortOrder)
      .subscribe({
        next: (res) => {
          this.categories.set(res.data ?? []);
          this.total.set(res.meta?.total ?? 0);
          this.totalPages.set(Math.max(1, res.meta?.totalPages ?? 1));
          this.loading.set(false);
        },
        error: (err) => {
          this.error.set(extractCatalogError(err, 'Không tải được danh sách danh mục.'));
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
    this.sortOption = 'name:asc';
    this.page.set(1);
    this.tai();
  }

  doiTrang(nextPage: number): void {
    if (nextPage < 1 || nextPage > this.totalPages()) return;
    this.page.set(nextPage);
    this.tai();
  }

  luu(): void {
    this.modalError.set('');
    const name = this.form.name.trim();
    if (!name) {
      this.modalError.set('Tên danh mục không được để trống.');
      return;
    }

    const payload: CreateCategoryRequest = { name };
    const desc = this.form.description.trim();
    if (desc || this.editingId) {
      payload.description = desc;
    }

    this.saving.set(true);
    const req$ = this.editingId
      ? this.categoryService.update(this.editingId, payload)
      : this.categoryService.create(payload);

    req$.subscribe({
      next: () => {
        this.saving.set(false);
        this.hienModal = false;
        this.toastType.set('success');
        this.toastMsg.set(
          this.editingId
            ? 'Đã cập nhật danh mục thành công.'
            : 'Đã thêm danh mục mới thành công.',
        );
        if (!this.editingId) this.page.set(1);
        this.tai();
      },
      error: (err) => {
        this.modalError.set(
          extractCatalogError(
            err,
            this.editingId ? 'Không thể cập nhật danh mục.' : 'Không thể tạo danh mục.',
          ),
        );
        this.saving.set(false);
      },
    });
  }

  xacNhanXoa(): void {
    const target = this.categoryToDelete();
    if (!target) return;
    this.categoryToDelete.set(null);

    this.categoryService.remove(target.id).subscribe({
      next: () => {
        this.toastType.set('success');
        this.toastMsg.set('Đã xóa danh mục thành công.');
        if (this.categories().length === 1 && this.page() > 1) {
          this.page.set(this.page() - 1);
        }
        this.tai();
      },
      error: (err) => {
        this.toastType.set('error');
        this.toastMsg.set(extractCatalogError(err, 'Không thể xóa danh mục.'));
      },
    });
  }
}
