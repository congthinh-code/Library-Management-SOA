
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { CirculationService } from '../../../core/services/circulation.service';
import {
  ReturnRecord,
  ReturnCondition,
  LoanStatus,
} from '../../../core/models/circulation.model';

@Component({
  selector: 'app-return-detail',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './return-detail.html',
  styleUrls: [
    './return-detail.css',
    '../../books/catalog-ui.css',
  ],
})
export class ReturnDetail implements OnInit {
  returnRecord = signal<ReturnRecord | null>(null);

  loading = signal(false);
  error = signal('');

  constructor(
    private readonly route: ActivatedRoute,
    private readonly circulationService: CirculationService
  ) {}

  ngOnInit(): void {
    this.route.paramMap.subscribe(params => {
      const id = params.get('id');

      if (!id) {
        this.error.set('Không tìm thấy mã phiếu trả sách.');
        return;
      }

      this.taiChiTiet(id);
    });
  }

  taiChiTiet(id: string): void {
    this.loading.set(true);
    this.error.set('');

    this.circulationService.findOneReturn(id).subscribe({
      next: (res) => {
        this.returnRecord.set(res.data);
        this.loading.set(false);
      },
      error: (err) => {
        console.error('Lỗi tải chi tiết phiếu trả:', err);

        this.error.set(
          err?.error?.message ||
          'Không thể tải thông tin phiếu trả sách.'
        );

        this.loading.set(false);
      },
    });
  }

  tenTinhTrang(condition: ReturnCondition | null | undefined): string {
    switch (condition) {
      case 'GOOD':
        return 'Tốt';
      case 'DAMAGED':
        return 'Hư hỏng';
      case 'LOST':
        return 'Mất';
      default:
        return 'Không xác định';
    }
  }

  classTinhTrang(condition: ReturnCondition | null | undefined): string {
    switch (condition) {
      case 'GOOD':
        return 'condition-good';
      case 'DAMAGED':
        return 'condition-damaged';
      case 'LOST':
        return 'condition-lost';
      default:
        return '';
    }
  }

  tenTrangThai(status: string | undefined): string {
    switch (status) {
      case 'RETURNED':
        return 'Đã trả';
      case 'BORROWED':
        return 'Đang mượn';
      case 'PARTIALLY_RETURNED':
        return 'Trả một phần';
      case 'OVERDUE':
        return 'Quá hạn';
      case 'LOST':
        return 'Đã mất';
      default:
        return status || 'Không xác định';
    }
  }

  tenLoaiViPham(type: string): string {
    switch (type) {
      case 'OVERDUE':
        return 'Trả sách quá hạn';
      case 'DAMAGED':
        return 'Làm hư hỏng sách';
      case 'LOST':
        return 'Làm mất sách';
      default:
        return type;
    }
  }

  tinhTien(value: number | undefined): string {
    return (value ?? 0).toLocaleString('vi-VN') + ' đ';
  }
}
