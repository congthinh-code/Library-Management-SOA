import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { CirculationService } from '../../../core/services/circulation.service';
import {
  LoanItem,
  LoanStatus,
  LoanDetailStatus,
} from '../../../core/models/circulation.model';

@Component({
  selector: 'app-loan-detail',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './loan-detail.html',
  styleUrls: ['./loan-detail.css', '../../books/catalog-ui.css'],
})
export class LoanDetail implements OnInit {
  loan = signal<LoanItem | null>(null);
  loading = signal(false);
  error = signal('');

  constructor(
    private readonly route: ActivatedRoute,
    private readonly circulationService: CirculationService,
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');

    if (!id) {
      this.error.set('Không tìm thấy mã phiếu mượn.');
      return;
    }

    this.taiChiTiet(id);
  }

  taiChiTiet(id: string): void {
    this.loading.set(true);
    this.error.set('');

    this.circulationService.findOne(id).subscribe({
      next: (res) => {
        this.loan.set(res.data);
        this.loading.set(false);
      },
      error: (err) => {
        const message = err?.error?.message;

        this.error.set(
          Array.isArray(message)
            ? message.join(', ')
            : message || 'Không tải được chi tiết phiếu mượn.',
        );

        this.loading.set(false);
      },
    });
  }

  tenTrangThai(status: LoanStatus | LoanDetailStatus): string {
    const labels: Record<string, string> = {
      BORROWED: 'Đang mượn',
      PARTIALLY_RETURNED: 'Trả một phần',
      RETURNED: 'Đã trả',
      OVERDUE: 'Quá hạn',
      LOST: 'Đã mất',
    };

    return labels[status] ?? status;
  }

  tenTinhTrangTra(condition: string | null): string {
    const labels: Record<string, string> = {
      GOOD: 'Tốt',
      DAMAGED: 'Hư hỏng',
      LOST: 'Mất',
    };

    return condition ? labels[condition] ?? condition : 'Chưa trả';
  }

  ngayQuaHan(): boolean {
    return this.loan()?.isOverdue ?? false;
  }
}
