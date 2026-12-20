
import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReaderService } from '../core/docgia';

@Component({
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="page">
      <small>ĐỘC GIẢ / HỒ SƠ CỦA TÔI</small>

      <h1>Hồ sơ độc giả</h1>

      <p *ngIf="dangTai">Đang tải hồ sơ...</p>

      <p class="error" *ngIf="loi">{{ loi }}</p>

      <article class="card" *ngIf="hoSo">
        <div class="grid">

          <div>
            <label>Mã độc giả</label>
            <b>{{ hoSo.readerCode }}</b>
          </div>

          <div>
            <label>Họ và tên</label>
            <b>{{ hoSo.fullName }}</b>
          </div>

          <div>
            <label>Email</label>
            <b>{{ hoSo.email || '—' }}</b>
          </div>

          <div>
            <label>Số điện thoại</label>
            <b>{{ hoSo.phone || '—' }}</b>
          </div>

          <div>
            <label>Loại độc giả</label>
            <b>
              {{ hoSo.readerType === 'STUDENT' ? 'Sinh viên' : 'Giảng viên' }}
            </b>
          </div>

          <div>
            <label>Trạng thái thẻ</label>
            <b>{{ trangThai }}</b>
          </div>

        </div>
      </article>
    </section>
  `,
  styles: [`
    .page {
      padding: 32px;
    }

    small {
      color: #0F9D9A;
      font-weight: 700;
    }

    h1 {
      color: #17365D;
      margin-bottom: 24px;
    }

    .card {
      background: #fff;
      border: 1px solid #e5eaf0;
      border-radius: 14px;
      padding: 24px;
      margin-top: 20px;
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 22px;
    }

    label {
      display: block;
      color: #718096;
      font-size: 13px;
      margin-bottom: 7px;
    }

    b {
      color: #17365D;
    }

    .error {
      color: #b91c1c;
    }
  `]
})
export class HoSoCaNhan implements OnInit {

  hoSo: any = null;
  loi = '';
  dangTai = true;

  constructor(
    private reader: ReaderService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.reader.docGiaHienTai().subscribe({

      next: (response: any) => {
        console.log('Dữ liệu hồ sơ:', response);

        this.hoSo = response?.data ?? response;
        this.dangTai = false;

        this.cdr.detectChanges();
      },

      error: (error: any) => {
        console.error('Lỗi tải hồ sơ:', error);

        this.loi =
          error?.error?.message || 'Không tải được hồ sơ độc giả';

        this.dangTai = false;

        this.cdr.detectChanges();
      }

    });
  }

  get trangThai(): string {
    switch (this.hoSo?.cardStatus) {
      case 'ACTIVE':
        return 'Hoạt động';

      case 'SUSPENDED':
        return 'Tạm khóa';

      case 'EXPIRED':
        return 'Hết hạn';

      default:
        return 'Không xác định';
    }
  }
}
