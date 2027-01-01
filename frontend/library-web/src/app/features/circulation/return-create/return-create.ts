
import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { CirculationService } from '../../../core/services/circulation.service';
import {
  CreateReturnRequest,
  LoanItem,
  ReturnCondition,
  ReturnedItem,
} from '../../../core/models/circulation.model';

interface ReturnSelection {
  bookCopyId: string;
  condition: ReturnCondition;
  notes: string;
  selected: boolean;
}

@Component({
  selector: 'app-return-create',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './return-create.html',
  styleUrls: ['./return-create.css', '../../books/catalog-ui.css'],
})
export class ReturnCreate {
  loanId = '';
  staffId: number | null = null;
  notes = '';

  loan = signal<LoanItem | null>(null);
  selections = signal<ReturnSelection[]>([]);

  loading = signal(false);
  submitting = signal(false);
  error = signal('');
  success = signal('');
  heldItems = signal<ReturnedItem[]>([]);

  constructor(private readonly circulationService: CirculationService) {}

  taiPhieuMuon(): void {
    const id = String(this.loanId ?? '').trim();

    this.error.set('');
    this.success.set('');
    this.heldItems.set([]);
    this.loan.set(null);
    this.selections.set([]);

    if (!id) {
      this.error.set('Vui lòng nhập mã phiếu mượn.');
      return;
    }

    this.loading.set(true);

    this.circulationService.findOne(id).subscribe({
      next: (res) => {
        const loan = res.data;
        this.loan.set(loan);

        const pendingItems = (loan.details ?? [])
          .filter(
            (detail) =>
              detail.status === 'BORROWED' ||
              detail.status === 'OVERDUE',
          )
          .filter((detail) => !detail.returnDate)
          .map((detail) => ({
            bookCopyId: detail.bookCopyId,
            condition: 'GOOD' as ReturnCondition,
            notes: '',
            selected: false,
          }));

        this.selections.set(pendingItems);
        this.loading.set(false);

        if (pendingItems.length === 0) {
          this.error.set('Phiếu mượn không còn bản sao nào có thể trả.');
        }
      },
      error: (err) => {
        const message = err?.error?.message;

        this.error.set(
          Array.isArray(message)
            ? message.join(', ')
            : message || 'Không tìm thấy phiếu mượn.',
        );

        this.loading.set(false);
      },
    });
  }

  capNhatLuaChon(index: number, changes: Partial<ReturnSelection>): void {
    this.selections.update((items) =>
      items.map((item, i) =>
        i === index ? { ...item, ...changes } : item,
      ),
    );
  }

  soSachDaChon(): number {
    return this.selections().filter((item) => item.selected).length;
  }

  xacNhanTraSach(): void {
    const loan = this.loan();

    if (!loan) {
      this.error.set('Vui lòng tải thông tin phiếu mượn trước.');
      return;
    }

    const selectedItems = this.selections().filter(
      (item) => item.selected,
    );

    if (selectedItems.length === 0) {
      this.error.set('Vui lòng chọn ít nhất một cuốn sách cần trả.');
      return;
    }

    const request: CreateReturnRequest = {
      loanId: loan.id,
      items: selectedItems.map((item) => ({
        bookCopyId: item.bookCopyId,
        condition: item.condition,
        notes: item.notes.trim() || undefined,
      })),
      notes: this.notes.trim() || undefined,
    };

    if (this.staffId !== null && this.staffId > 0) {
      request.staffId = this.staffId;
    }

    this.submitting.set(true);
    this.error.set('');
    this.success.set('');
    this.heldItems.set([]);

    this.circulationService.createReturn(request).subscribe({
      next: (res) => {
        const held = (res.data?.returnedItems ?? []).filter((item) => item.heldFor);
        this.heldItems.set(held);
        this.success.set(res.message || 'Trả sách thành công.');
        this.loan.set(null);
        this.selections.set([]);
        this.loanId = '';
        this.notes = '';
        this.staffId = null;
        this.submitting.set(false);
      },
      error: (err) => {
        const message = err?.error?.message;

        this.error.set(
          Array.isArray(message)
            ? message.join(', ')
            : message || 'Không thể thực hiện trả sách.',
        );

        this.submitting.set(false);
      },
    });
  }
}
