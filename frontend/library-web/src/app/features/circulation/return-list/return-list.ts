
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { CirculationService } from '../../../core/services/circulation.service';
import {
  ReturnCondition,
  ReturnRecord,
} from '../../../core/models/circulation.model';

@Component({
  selector: 'app-return-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './return-list.html',
  styleUrls: ['./return-list.css', '../../books/catalog-ui.css'],
})
export class ReturnList implements OnInit {
  returns = signal<ReturnRecord[]>([]);
  loading = signal(false);
  error = signal('');

  page = signal(1);
  limit = 10;
  total = signal(0);
  totalPages = signal(0);

  loanId = '';
  readerId = '';
  selectedCondition: ReturnCondition | '' = '';

  constructor(private readonly circulationService: CirculationService) {}

  ngOnInit(): void {
    this.taiDanhSach();
  }

  taiDanhSach(): void {
    this.loading.set(true);
    this.error.set('');

    const loanIdValue = String(this.loanId ?? '').trim();
    const readerIdValue = String(this.readerId ?? '').trim();

    this.circulationService.findAllReturns({
      page: this.page(),
      limit: this.limit,
      loanId: loanIdValue || undefined,
      readerId: readerIdValue ? Number(readerIdValue) : undefined,
      condition: this.selectedCondition || undefined,
    }).subscribe({
      next: (res) => {
        this.returns.set(res.data ?? []);
        this.total.set(res.meta?.total ?? 0);
        this.totalPages.set(res.meta?.totalPages ?? 0);
        this.loading.set(false);
      },
      error: (err) => {
        const message = err?.error?.message;

        this.error.set(
          Array.isArray(message)
            ? message.join(', ')
            : message || 'Không tải được lịch sử trả sách.',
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
    this.loanId = '';
    this.readerId = '';
    this.selectedCondition = '';
    this.page.set(1);
    this.taiDanhSach();
  }

  doiTrang(nextPage: number): void {
    if (nextPage < 1 || nextPage > this.totalPages()) {
      return;
    }

    this.page.set(nextPage);
    this.taiDanhSach();
  }

  tenTinhTrang(condition: ReturnCondition): string {
    const labels: Record<ReturnCondition, string> = {
      GOOD: 'Tốt',
      DAMAGED: 'Hư hỏng',
      LOST: 'Mất',
    };

    return labels[condition] ?? condition;
  }

  classTinhTrang(condition: ReturnCondition): string {
    const classes: Record<ReturnCondition, string> = {
      GOOD: 'condition-good',
      DAMAGED: 'condition-damaged',
      LOST: 'condition-lost',
    };

    return classes[condition] ?? '';
  }

  tongSoTrang(): number {
    return this.totalPages();
  }
}
