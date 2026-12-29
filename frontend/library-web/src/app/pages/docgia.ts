import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ReaderService } from '../core/docgia';
import { DocGiaData } from '../core/models';
import { AuthService } from '../core/athu';
import { HttpClient } from '@angular/common/http';
import { AUTH_API_URL, READER_API_URL } from '../core/cauhinh';
import { timeout } from 'rxjs';

interface ReaderAccountOption {
  userId: string;
  username: string;
  email: string | null;
  linkedReaderId: number | null;
}

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="page">

      <!-- TOAST THÔNG BÁO -->
      <div
        class="toast"
        *ngIf="thongBao"
        [class.toast-success]="loaiThongBao === 'success'"
        [class.toast-error]="loaiThongBao === 'error'"
        role="alert"
      >
        <span>{{ thongBao }}</span>
        <button
          type="button"
          (click)="dongThongBao()"
          aria-label="Đóng thông báo"
        >
          ×
        </button>
      </div>

      <!-- HEADER -->
      <header class="page-header">
        <div>
          <div class="breadcrumb">QUẢN TRỊ <span>/</span> ĐỘC GIẢ</div>
          <h1>Quản lý độc giả</h1>
          <p>Quản lý hồ sơ và trạng thái thẻ độc giả trong hệ thống.</p>
        </div>

        <button *ngIf="canCreateAccount" class="btn-primary" (click)="moTao()">
          ＋ Thêm độc giả
        </button>
      </header>

      <!-- DANH SÁCH -->
      <section class="panel">

        <div class="panel-header">
          <div>
            <h2>Danh sách độc giả</h2>
            <p>Thông tin hồ sơ và tình trạng thẻ độc giả</p>
          </div>

          <div class="count">{{ ds.length }} độc giả</div>
        </div>

        <!-- TÌM KIẾM -->
        <div class="tools">
          <div class="search-box">
            <span class="search-icon">⌕</span>

            <input
              [(ngModel)]="search"
              placeholder="Tìm mã độc giả hoặc họ tên..."
              (keyup.enter)="tai()"
            />
          </div>

          <button class="btn-search" (click)="tai()">Tìm kiếm</button>
          <button class="btn-refresh" (click)="lamMoi()">Làm mới</button>
        </div>

        <p class="msg" *ngIf="loi">{{ loi }}</p>

        <!-- BẢNG ĐỘC GIẢ -->
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>MÃ ĐỘC GIẢ</th>
                <th>HỌ VÀ TÊN</th>
                <th>EMAIL</th>
                <th>ĐỐI TƯỢNG</th>
                <th>TRẠNG THÁI THẺ</th>
                <th class="action-col">THAO TÁC</th>
              </tr>
            </thead>

            <tbody>
              <tr *ngFor="let d of ds">
                <td class="id-cell">{{ d.readerCode }}</td>

                <td>
                  <div class="user-cell">
                    <div class="avatar">
                      {{ d.fullName.charAt(0).toUpperCase() }}
                    </div>
                    <span class="username">{{ d.fullName }}</span>
                  </div>
                </td>

                <td class="email-cell">{{ d.email || '—' }}</td>

                <td>
                  <span class="type">
                    {{ d.readerType === 'STUDENT' ? 'Sinh viên' : 'Giảng viên' }}
                  </span>
                </td>

                <td>
                  <span
                    class="status"
                    [class.off]="d.cardStatus !== 'ACTIVE'"
                    [class.expired]="d.cardStatus === 'EXPIRED'"
                  >
                    <span class="status-dot"></span>
                    {{ trangThai(d.cardStatus) }}
                  </span>
                </td>

                <td class="action-col">
                  <button class="btn-view" (click)="xemChiTiet(d)">
                    Xem
                  </button>

                  <button class="btn-edit" (click)="chon(d)">
                    Sửa
                  </button>
                </td>
              </tr>

              <tr *ngIf="!ds.length">
                <td colspan="6" class="empty">
                  <div class="empty-icon">♧</div>
                  <strong>Chưa có dữ liệu độc giả</strong>
                  <p>Thử tải lại danh sách hoặc thay đổi từ khóa tìm kiếm.</p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="panel-footer">
          Hiển thị <strong>{{ ds.length }}</strong> độc giả
        </div>
      </section>

      <!-- MODAL THÊM / SỬA -->
      <div class="shade" *ngIf="hien">
        <form class="modal editor-modal" (ngSubmit)="luu()">

          <div class="modal-header">
            <div>
              <div class="modal-label">QUẢN LÝ HỆ THỐNG</div>

              <h2>
                {{ dangSua ? 'Cập nhật độc giả' : 'Thêm độc giả mới' }}
              </h2>

              <p>
                {{
                  dangSua
                    ? 'Chỉnh sửa thông tin hồ sơ độc giả.'
                    : 'Nhập thông tin để tạo hồ sơ độc giả.'
                }}
              </p>
            </div>

            <button
              type="button"
              class="btn-close"
              [disabled]="saving"
              (click)="closeEditor()"
            >
              ×
            </button>
          </div>

          @if (dangSua && originalUserId !== null) {
  <p class="linked-account">
    Tài khoản: <strong>{{ linkedUsername() }}</strong>
  </p>
}

<div class="editor-grid">

  <h3 class="editor-wide editor-title">Thông tin độc giả</h3>

  <div class="form-group">
    <label>Họ và tên</label>
    <input name="fullName" [(ngModel)]="form.fullName"
      placeholder="Nhập họ và tên" required maxlength="150">
  </div>

  <div class="form-group">
    <label>Đối tượng</label>
    <select name="readerType" [(ngModel)]="form.readerType">
      <option value="STUDENT">Sinh viên</option>
      <option value="LECTURER">Giảng viên</option>
    </select>
  </div>

  <div class="form-group">
    <label>Email</label>
    <input name="email" [(ngModel)]="form.email" type="email"
      [required]="!dangSua"
      placeholder="example@email.com">
  </div>

  <div class="form-group">
    <label>Số điện thoại</label>
    <input name="phone" [(ngModel)]="form.phone"
      type="tel" placeholder="Nhập số điện thoại">
  </div>

  @if (!dangSua) {

    <h3 class="editor-wide editor-title">Thông tin đăng nhập</h3>

    <div class="form-group editor-wide">
      <label>Tên đăng nhập</label>
      <input name="newUsername" [(ngModel)]="newUsername"
        required minlength="3" maxlength="50"
        pattern="[a-zA-Z0-9._-]+"
        placeholder="Nhập tên đăng nhập">
    </div>

    <div class="form-group">
      <label>Mật khẩu</label>
      <input name="newPassword" [(ngModel)]="newPassword"
        type="password" required minlength="8" maxlength="72"
        autocomplete="new-password"
        placeholder="Tối thiểu 8 ký tự">
    </div>

    <div class="form-group">
      <label>Xác nhận mật khẩu</label>
      <input name="confirmPassword" [(ngModel)]="confirmPassword"
        type="password" required autocomplete="new-password"
        placeholder="Nhập lại mật khẩu">
    </div>

  }

  @if (dangSua) {
    <div class="form-group editor-wide">
      <label>Trạng thái thẻ</label>
      <select name="cardStatus" [(ngModel)]="form.cardStatus">
        <option value="ACTIVE">Hoạt động</option>
        <option value="SUSPENDED">Tạm khóa</option>
        <option value="EXPIRED">Hết hạn</option>
      </select>
    </div>
  }

</div>

<p class="msg" *ngIf="loi">{{ loi }}</p>

          <div class="modal-footer">
            <button
              type="button"
              class="btn-cancel"
              [disabled]="saving"
              (click)="closeEditor()"
            >
              Hủy
            </button>

            <button type="submit" class="btn-primary" [disabled]="saving">
              {{ saving ? 'Đang lưu...' : 'Lưu thông tin' }}
            </button>
          </div>

        </form>
      </div>

      <!-- MODAL XEM CHI TIẾT -->
      <div class="shade" *ngIf="chiTiet">
        <div class="modal detail-modal">

          <div class="modal-header">
            <div>
              <div class="modal-label">THÔNG TIN ĐỘC GIẢ</div>
              <h2>Chi tiết độc giả</h2>
              <p>Thông tin hồ sơ và tình trạng thẻ thư viện.</p>
            </div>

            <button
              type="button"
              class="btn-close"
              (click)="dongChiTiet()"
            >
              ×
            </button>
          </div>

          <div class="detail-profile">
            <div class="detail-avatar">
              {{ chiTiet.fullName.charAt(0).toUpperCase() }}
            </div>

            <div>
              <h3>{{ chiTiet.fullName }}</h3>
              <span>{{ chiTiet.readerCode }}</span>
            </div>
          </div>

          <div class="detail-content">

            <div class="detail-item">
              <label>Mã độc giả</label>
              <strong>{{ chiTiet.readerCode }}</strong>
            </div>

            <div class="detail-item">
              <label>Họ và tên</label>
              <strong>{{ chiTiet.fullName }}</strong>
            </div>

            <div class="detail-item">
              <label>Email</label>
              <strong>{{ chiTiet.email || '—' }}</strong>
            </div>

            <div class="detail-item">
              <label>Số điện thoại</label>
              <strong>{{ chiTiet.phone || '—' }}</strong>
            </div>

            <div class="detail-item">
              <label>Đối tượng</label>
              <strong>
                {{
                  chiTiet.readerType === 'STUDENT'
                    ? 'Sinh viên'
                    : 'Giảng viên'
                }}
              </strong>
            </div>

            <div class="detail-item">
              <label>Trạng thái thẻ</label>
              <strong
                [class.detail-active]="chiTiet.cardStatus === 'ACTIVE'"
                [class.detail-inactive]="chiTiet.cardStatus !== 'ACTIVE'"
              >
                {{ trangThai(chiTiet.cardStatus) }}
              </strong>
            </div>

            <div class="detail-item">
              <label>ID độc giả</label>
              <strong>{{ chiTiet.readerId }}</strong>
            </div>

            <div class="detail-item">
              <label>User ID</label>
              <strong>{{ chiTiet.userId ?? 'Chưa liên kết' }}</strong>
            </div>

          </div>

          <div class="modal-footer">
            <button
              type="button"
              class="btn-cancel"
              (click)="dongChiTiet()"
            >
              Đóng
            </button>

            <button
              type="button"
              class="btn-primary"
              (click)="suaTuChiTiet()"
            >
              Chỉnh sửa
            </button>
          </div>

        </div>
      </div>

    </div>
  `,

  styles: [`
    * {
      box-sizing: border-box;
    }

    /* TOAST THÔNG BÁO */
    .toast {
      position: fixed;
      top: 24px;
      right: 24px;
      z-index: 2001;
      min-width: 280px;
      max-width: min(420px, calc(100vw - 32px));
      padding: 14px 17px;
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 15px;
      box-shadow: 0 8px 25px #00000020;
      font-size: 14px;
      font-weight: 650;
      animation: toastIn .25s ease;
    }

    .toast-success {
      background: #e8f6ef;
      color: #168052;
      border: 1px solid #b7e4cc;
    }

    .toast-error {
      background: #fff0ef;
      color: #c0392b;
      border: 1px solid #f2c2be;
    }

    .toast button {
      border: none;
      background: transparent;
      color: inherit;
      font-size: 22px;
      line-height: 1;
      padding: 0 2px;
      cursor: pointer;
    }

    @keyframes toastIn {
      from {
        opacity: 0;
        transform: translateY(-10px);
      }

      to {
        opacity: 1;
        transform: translateY(0);
      }
    }

    .page {
      padding: 34px;
      max-width: 1350px;
      margin: auto;
      color: #334155;
    }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 20px;
      margin-bottom: 30px;
    }

    .breadcrumb {
      color: #0f9d9a;
      font-size: 12px;
      font-weight: 750;
      letter-spacing: .7px;
    }

    .breadcrumb span {
      color: #94a3b8;
      padding: 0 5px;
    }

    h1 {
      color: #17365d;
      font-size: 30px;
      font-weight: 750;
      margin: 9px 0;
    }

    .page-header p,
    .panel-header p {
      color: #8492a6;
      margin: 0;
      font-size: 14px;
    }

    button {
      cursor: pointer;
      font: inherit;
      font-weight: 600;
      transition: .2s ease;
    }

    .btn-primary {
      background: #17365d;
      color: white;
      border: none;
      border-radius: 9px;
      padding: 12px 19px;
      box-shadow: 0 3px 8px #17365d20;
    }

    .btn-primary:hover {
      background: #234c78;
      transform: translateY(-1px);
    }

    .panel {
      background: white;
      border: 1px solid #e7edf3;
      border-radius: 15px;
      padding: 24px;
      box-shadow: 0 4px 18px #17365d08;
    }

    .panel-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 22px;
    }

    .panel-header h2 {
      color: #17365d;
      font-size: 18px;
      margin: 0 0 6px;
    }

    .count {
      background: #eaf4f7;
      color: #167e83;
      padding: 7px 13px;
      border-radius: 20px;
      font-size: 12px;
      font-weight: 700;
    }

    .tools {
      display: flex;
      gap: 10px;
      margin-bottom: 22px;
      flex-wrap: wrap;
    }

    .search-box {
      display: flex;
      align-items: center;
      gap: 8px;
      border: 1px solid #dce5ed;
      border-radius: 9px;
      padding: 0 12px;
      max-width: 420px;
      width: 100%;
      background: white;
    }

    .search-box:focus-within {
      border-color: #0f9d9a;
      box-shadow: 0 0 0 3px #0f9d9a15;
    }

    .search-icon {
      color: #8492a6;
      font-size: 23px;
    }

    input, select {
      font: inherit;
      outline: none;
    }

    .search-box input {
      border: none;
      padding: 12px 0;
      width: 100%;
      min-width: 0;
    }

    .btn-search {
      background: #17365d;
      color: white;
      border: none;
      border-radius: 9px;
      padding: 11px 20px;
    }

    .btn-search:hover {
      background: #234c78;
    }

    .btn-refresh {
      background: #eef3f8;
      color: #34516f;
      border: none;
      border-radius: 9px;
      padding: 11px 17px;
    }

    .btn-refresh:hover {
      background: #e1eaf2;
    }

    .table-wrap {
      overflow-x: auto;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      text-align: left;
    }

    th {
      background: #f7f9fc;
      color: #718096;
      font-size: 11px;
      font-weight: 750;
      letter-spacing: .5px;
      padding: 15px;
      border-bottom: 1px solid #e9eef4;
    }

    td {
      padding: 15px;
      border-bottom: 1px solid #edf1f5;
      white-space: nowrap;
      font-size: 14px;
    }

    tbody tr:hover {
      background: #f8fbfd;
    }

    .id-cell {
      color: #8492a6;
      font-weight: 650;
    }

    .user-cell {
      display: flex;
      align-items: center;
      gap: 11px;
    }

    .avatar {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      display: grid;
      place-items: center;
      background: #e8f3f5;
      color: #0f8589;
      font-weight: 750;
    }

    .username {
      color: #243c57;
      font-weight: 650;
    }

    .email-cell {
      color: #718096;
    }

    .type {
      display: inline-block;
      background: #edf3f9;
      color: #34516f;
      padding: 6px 10px;
      border-radius: 7px;
      font-size: 12px;
      font-weight: 650;
    }

    .status {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      background: #e8f6ef;
      color: #168052;
      border-radius: 20px;
      padding: 6px 10px;
      font-size: 12px;
      font-weight: 650;
    }

    .status-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #20a36a;
    }

    .status.off {
      background: #fff4e5;
      color: #a05b00;
    }

    .status.off .status-dot {
      background: #d28b24;
    }

    .status.expired {
      background: #fff0ef;
      color: #c0392b;
    }

    .status.expired .status-dot {
      background: #d94c43;
    }

    .action-col {
      text-align: center;
    }

    .btn-view {
      background: #e0f2f1;
      color: #087e78;
      border: none;
      border-radius: 7px;
      padding: 7px 15px;
      font-size: 12px;
      margin-right: 6px;
    }

    .btn-view:hover {
      background: #c5e9e6;
    }

    .btn-edit {
      background: #edf3f9;
      color: #17365d;
      border: none;
      border-radius: 7px;
      padding: 7px 15px;
      font-size: 12px;
    }

    .btn-edit:hover {
      background: #dce9f4;
    }

    .empty {
      text-align: center;
      padding: 45px 15px;
      color: #718096;
    }

    .empty-icon {
      font-size: 30px;
      color: #a5b5c5;
      margin-bottom: 10px;
    }

    .empty strong {
      color: #53677e;
      display: block;
    }

    .empty p {
      font-size: 13px;
      margin: 7px 0 0;
    }

    .panel-footer {
      border-top: 1px solid #edf1f5;
      padding-top: 15px;
      margin-top: 5px;
      font-size: 13px;
      color: #8492a6;
    }

    .panel-footer strong {
      color: #17365d;
    }

    /* MODAL */
    .shade {
      position: fixed;
      inset: 0;
      background: #10243b80;
      display: grid;
      place-items: center;
      padding: 16px;
      z-index: 1000;
    }

    .modal {
      background: white;
      border-radius: 16px;
      padding: 26px;
      width: min(460px, 100%);
      max-height: 90vh;
      overflow-y: auto;
      display: grid;
      gap: 14px;
      box-shadow: 0 20px 60px #10243b30;
    }

    .modal-header {
      display: flex;
      justify-content: space-between;
      gap: 15px;
      margin-bottom: 3px;
    }

    .modal-label {
      color: #0f9d9a;
      font-size: 10px;
      font-weight: 750;
      letter-spacing: .7px;
    }

    .modal h2 {
      color: #17365d;
      margin: 7px 0;
      font-size: 21px;
    }

    .modal-header p {
      color: #8492a6;
      font-size: 13px;
      margin: 0;
    }

    .btn-close {
      background: #f1f5f9;
      color: #64748b;
      border: none;
      border-radius: 8px;
      width: 32px;
      height: 32px;
      font-size: 22px;
      flex-shrink: 0;
    }

    .btn-close:hover {
      background: #e2e8f0;
    }

    .form-group {
      display: grid;
      gap: 8px;
    }

    .form-group label {
      color: #334155;
      font-size: 13px;
      font-weight: 650;
    }

    .form-group input,
    .form-group select {
      width: 100%;
      padding: 12px;
      border: 1px solid #dce5ed;
      border-radius: 8px;
      background: white;
    }

    .form-group input:focus,
    .form-group select:focus {
      border-color: #0f9d9a;
      box-shadow: 0 0 0 3px #0f9d9a15;
    }

    .modal-footer {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      padding-top: 8px;
      border-top: 1px solid #edf1f5;
    }

    .btn-cancel {
      background: #edf2f7;
      color: #475569;
      border: none;
      border-radius: 8px;
      padding: 11px 17px;
    }

    .btn-cancel:hover {
      background: #e2e8f0;
    }

    .msg {
      color: #c0392b;
      font-size: 13px;
      margin: 0;
    }

    .modal.editor-modal {
      width: min(740px, 100%);
      padding: 28px;
    }

    .editor-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;
    }

    .editor-wide {
      grid-column: 1 / -1;
    }

    .editor-title {
      margin: 8px 0 0;
      padding-top: 12px;
      border-top: 1px solid #e7edf3;
      color: #17365d;
      font-size: 16px;
      font-weight: 700;
    }

    .linked-account {
      background: #edf4ff;
      color: #245b9e;
      padding: 12px;
      border-radius: 8px;
      margin: 0;
    }

    @media (max-width: 650px) {
      .editor-grid {
        grid-template-columns: 1fr;
      }

      .modal.editor-modal {
        padding: 20px;
      }
    }

    /* CHI TIẾT ĐỘC GIẢ */
    .detail-modal {
      width: min(550px, 100%);
    }

    .detail-profile {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 15px;
      background: #f1f7fa;
      border-radius: 12px;
    }

    .detail-avatar {
      width: 50px;
      height: 50px;
      display: grid;
      place-items: center;
      border-radius: 13px;
      background: #d9eeee;
      color: #087e78;
      font-size: 22px;
      font-weight: 750;
    }

    .detail-profile h3 {
      color: #17365d;
      font-size: 17px;
      margin: 0 0 5px;
    }

    .detail-profile span {
      color: #8492a6;
      font-size: 13px;
    }

    .detail-content {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }

    .detail-item {
      display: grid;
      gap: 7px;
      padding: 13px;
      background: #f7f9fc;
      border: 1px solid #e9eef4;
      border-radius: 9px;
      min-width: 0;
    }

    .detail-item label {
      color: #8492a6;
      font-size: 12px;
    }

    .detail-item strong {
      color: #17365d;
      font-size: 14px;
      overflow-wrap: anywhere;
    }

    .detail-item .detail-active {
      color: #168052;
    }

    .detail-item .detail-inactive {
      color: #c0392b;
    }

    @media (max-width: 650px) {
      .page {
        padding: 18px;
      }

      .page-header {
        align-items: flex-start;
        flex-direction: column;
      }

      h1 {
        font-size: 24px;
      }

      .panel {
        padding: 15px;
      }

      .panel-header {
        align-items: flex-start;
        flex-direction: column;
        gap: 10px;
      }

      .search-box {
        max-width: 100%;
      }
    }

    @media (max-width: 500px) {
      .detail-content {
        grid-template-columns: 1fr;
      }

      .toast {
        top: 12px;
        right: 12px;
        left: 12px;
        min-width: 0;
        max-width: none;
      }
    }
  `]
})
export class DocGia implements OnInit {
  ds: DocGiaData[] = [];
  search = '';
  loi = '';

  // TRẠNG THÁI TOAST
  thongBao = '';
  loaiThongBao: 'success' | 'error' = 'success';
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  hien = false;
  dangSua = false;
  id = 0;
  accounts: ReaderAccountOption[] = [];
  accountLoading = false;
  accountError = '';
  saving = false;
  originalUserId: number | null = null;
  newUsername = '';
  newPassword = '';
  confirmPassword = '';

  get canCreateAccount(): boolean { return this.auth.coVaiTro('ADMIN'); }

  linkedUsername(): string {
    return this.accounts.find(a => String(a.userId) === String(this.originalUserId))?.username
      ?? 'Tài khoản đã liên kết';
  }

  loadAccounts(): void {
    if (this.accountLoading) return;
    this.accountLoading = true;
    this.accountError = '';
    this.http.get<{ data: ReaderAccountOption[] }>(`${READER_API_URL}/readers/account-options`)
      .pipe(timeout({ first: 12000 })).subscribe({
        next: res => {
          this.accounts = res.data ?? [];
          this.accountLoading = false;
          this.cdr.detectChanges();
        },
        error: err => {
          this.accountLoading = false;
          this.accounts = [];
          this.accountError = this.errorText(err, 'Không tải được tài khoản.');
          this.cdr.detectChanges();
        },
      });
  }

  closeEditor(): void {
    if (this.saving) return;
    this.newPassword = '';
    this.confirmPassword = '';
    this.hien = false;
  }

  private errorText(err: any, fallback: string): string {
    const msg = err?.error?.message;
    return Array.isArray(msg) ? msg.join(', ') : typeof msg === 'string' ? msg : fallback;
  }

  // Độc giả đang được xem chi tiết
  chiTiet: DocGiaData | null = null;

  form: any = {
    readerCode: '',
    fullName: '',
    email: '',
    phone: '',
    readerType: 'STUDENT',
    cardStatus: 'ACTIVE',
    userId: null
  };

  constructor(
    private reader: ReaderService,
    private cdr: ChangeDetectorRef,
    private http: HttpClient,
    private auth: AuthService
  ) {}

  ngOnInit() {
    this.tai();
  }

  // HIỂN THỊ TOAST
  hienThongBao(message: string, type: 'success' | 'error') {
    this.thongBao = message;
    this.loaiThongBao = type;

    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }

    this.cdr.detectChanges();

    this.toastTimer = setTimeout(() => {
      this.thongBao = '';
      this.toastTimer = null;
      this.cdr.detectChanges();
    }, 4000);
  }

  // ĐÓNG TOAST
  dongThongBao() {
    this.thongBao = '';

    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
  }

  // TẢI DANH SÁCH
  tai() {
    this.loi = '';

    this.reader.danhSach(this.search).subscribe({
      next: (r: any) => {
        this.ds = Array.isArray(r?.data) ? r.data : [];
        this.cdr.detectChanges();
      },
      error: (e) => {
        this.loi = e?.error?.message || 'Không tải được độc giả';
        this.cdr.detectChanges();
      }
    });
  }

  // HIỂN THỊ TRẠNG THÁI THẺ
  trangThai(status: string): string {
    switch (status) {
      case 'ACTIVE':
        return 'Hoạt động';
      case 'SUSPENDED':
        return 'Tạm khóa';
      case 'EXPIRED':
        return 'Hết hạn';
      default:
        return status;
    }
  }

  // LÀM MỚI
  lamMoi() {
    this.search = '';
    this.tai();
  }

  // MỞ FORM THÊM
  moTao() {
    if (!this.canCreateAccount) return;
    this.dangSua = false;
    this.originalUserId = null;
    this.newUsername = '';
    this.newPassword = '';
    this.confirmPassword = '';
    this.id = 0;
    this.loi = '';

    this.form = {
      readerCode: '',
      fullName: '',
      email: '',
      phone: '',
      readerType: 'STUDENT',
      cardStatus: 'ACTIVE',
      userId: null
    };

    this.hien = true;
  }

  // CHỌN ĐỘC GIẢ ĐỂ SỬA
  chon(d: DocGiaData) {
    this.dangSua = true;
    this.id = d.readerId;
    this.loi = '';
    this.originalUserId = d.userId ?? null;
    this.newPassword = '';
    this.confirmPassword = '';
    this.form = { ...d, userId: d.userId == null ? null : String(d.userId) };
    this.loadAccounts();
    this.hien = true;
  }

  // XEM CHI TIẾT
  xemChiTiet(d: DocGiaData) {
    this.chiTiet = d;
  }

  // ĐÓNG CHI TIẾT
  dongChiTiet() {
    this.chiTiet = null;
  }

  // CHUYỂN TỪ CHI TIẾT SANG CHỈNH SỬA
  suaTuChiTiet() {
    if (!this.chiTiet) {
      return;
    }

    const docGia = this.chiTiet;
    this.chiTiet = null;
    this.chon(docGia);
  }

  // THÊM / CẬP NHẬT ĐỘC GIẢ
  luu() {
    if (this.saving) return;
    this.loi = '';
    const dangCapNhat = this.dangSua;
    const createAccount = !dangCapNhat;
    const common = {
      fullName: String(this.form.fullName ?? '').trim(),
      email: String(this.form.email ?? '').trim(),
      phone: String(this.form.phone ?? '').trim(),
      readerType: this.form.readerType,
    };
    if (!common.fullName) {
      this.loi = 'Vui lòng nhập họ và tên.';
      return;
    }
    const userId = this.form.userId == null ? null : Number(this.form.userId);
    if (createAccount) {
      if (!this.canCreateAccount) return;
      if (!/^[a-zA-Z0-9._-]{3,50}$/.test(this.newUsername.trim()) ||
        this.newPassword.length < 8 || !common.email) {
        this.loi = 'Kiểm tra tên đăng nhập, mật khẩu tối thiểu 8 ký tự và email.';
        return;
      }
      if (this.newPassword !== this.confirmPassword) {
        this.loi = 'Mật khẩu xác nhận không khớp.';
        return;
      }
    }
    this.saving = true;
    const data = { ...common, cardStatus: this.form.cardStatus, userId };
    const req = createAccount
      ? this.http.post(`${AUTH_API_URL}/auth/register-reader`, {
          ...common, phone: common.phone || undefined,
          username: this.newUsername.trim(), password: this.newPassword,
        })
      : this.http.patch(`${READER_API_URL}/readers/${this.id}/managed`, data);

    req.pipe(timeout({ first: 20000 })).subscribe({
      next: () => {
        this.saving = false;
        this.closeEditor();
        this.hienThongBao(
          dangCapNhat ? 'Cập nhật độc giả thành công!' : 'Thêm độc giả thành công!',
          'success',
        );
        this.tai();
      },
      error: e => {
        this.saving = false;
        this.loi = this.errorText(e, 'Chưa xác nhận được kết quả. Kiểm tra danh sách trước khi thử lại.');
        this.hienThongBao(this.loi, 'error');
        this.cdr.detectChanges();
      },
    });
  }
}