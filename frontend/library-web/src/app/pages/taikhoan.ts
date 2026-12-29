
import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../core/athu';
import { TaiKhoan } from '../core/models';
import { HttpClient } from '@angular/common/http';
import { AUTH_API_URL } from '../core/cauhinh';
import { timeout } from 'rxjs';

type RemovalPolicy = { action: 'DELETE' | 'LOCK'; message: string };

@Component({
 standalone: true,
 imports: [CommonModule, FormsModule],
 template: `
 <div class="page">

  <header class="page-header">
   <div>
    <div class="breadcrumb">QUẢN TRỊ <span>/</span> TÀI KHOẢN</div>
    <h1>Quản lý tài khoản</h1>
    <p>Quản lý thông tin và quyền truy cập tài khoản hệ thống.</p>
   </div>
   <button *ngIf="canManage" class="btn-primary" (click)="moTao()">
    <span>＋</span> Thêm tài khoản
   </button>
  </header>

  <section class="panel">

   <div class="panel-header">
    <div>
     <h2>Danh sách tài khoản</h2>
     <p>Thông tin các tài khoản đang có trong hệ thống</p>
    </div>
    <div class="count">
     {{ds.length}} tài khoản
    </div>
   </div>

   <div class="tools">
    <div class="search-box">
     <span class="search-icon">⌕</span>
     <input
      [(ngModel)]="search"
      placeholder="Tìm theo tên đăng nhập hoặc email..."
      (keyup.enter)="tai()"
     >
    </div>
    <button class="btn-search" (click)="tai()">Tìm kiếm</button>
    <button class="btn-refresh" (click)="lamMoi()">Làm mới</button>
   </div>

   <p class="msg" *ngIf="loi && !hien" role="alert">{{loi}}</p>
   <p class="success-message" *ngIf="notice" role="status">{{notice}}</p>

   <div class="table-wrap">
    <table>
     <thead>
      <tr>
       <th>ID</th>
       <th>TÀI KHOẢN</th>
       <th>EMAIL</th>
       <th>TRẠNG THÁI</th>
       <th class="action-col">THAO TÁC</th>
      </tr>
     </thead>

     <tbody>
      <tr *ngFor="let u of ds">
       <td class="id-cell">#{{u.userId}}</td>
       <td>
        <div class="user-cell">
         <div class="avatar">{{u.username.charAt(0).toUpperCase()}}</div>
         <span class="username">{{u.username}}</span>
        </div>
       </td>
       <td class="email-cell">{{u.email || 'Chưa cập nhật'}}</td>
       <td>
        <span class="status" [class.off]="!u.isActive">
         <span class="status-dot"></span>
         {{u.isActive ? 'Hoạt động' : 'Đã khóa'}}
        </span>
       </td>
       <td class="action-col">
        @if (canManage) {
          <button class="btn-edit" [disabled]="busy" (click)="chon(u)">Sửa</button>
          @if (!isSelf(u.userId)) {
            <button class="btn-remove" [disabled]="busy" (click)="requestRemove(u)">Xóa</button>
            @if (!u.isActive) {
              <button class="btn-unlock" [disabled]="busy" (click)="unlock(u)">Mở khóa</button>
            }
          }
        } @else {
          —
        }
       </td>
      </tr>

      <tr *ngIf="!ds.length">
       <td colspan="5" class="empty">
        <div class="empty-icon">♧</div>
        <strong>Chưa có dữ liệu tài khoản</strong>
        <p>Thử tải lại danh sách hoặc thay đổi từ khóa tìm kiếm.</p>
       </td>
      </tr>
     </tbody>
    </table>
   </div>

   <div class="panel-footer">
    Hiển thị <strong>{{ds.length}}</strong> tài khoản
   </div>
  </section>

  <div class="shade" *ngIf="hien">
   <form class="modal" (ngSubmit)="luu()">

    <div class="modal-header">
     <div>
      <div class="modal-label">QUẢN LÝ HỆ THỐNG</div>
      <h2>{{dangSua ? 'Cập nhật tài khoản' : 'Thêm tài khoản mới'}}</h2>
      <p>{{dangSua ? 'Chỉnh sửa thông tin tài khoản.' : 'Nhập thông tin để tạo tài khoản mới.'}}</p>
     </div>
     <button type="button" class="btn-close" [disabled]="saving" (click)="hien=false; loi=''">×</button>
    </div>

    <div class="form-group">
     <label>Tên đăng nhập</label>
     <input name="username" [(ngModel)]="form.username" (ngModelChange)="loi=''"
      placeholder="Nhập tên đăng nhập" required minlength="3" maxlength="50"
      autocomplete="username">
    </div>

    <div class="form-group">
     <label>Email</label>
     <input name="email" [(ngModel)]="form.email" (ngModelChange)="loi=''"
      type="email" placeholder="example@email.com" [required]="!dangSua" maxlength="150"
      autocomplete="email">
    </div>

    <ng-container *ngIf="!dangSua">
     <div class="form-group">
      <label for="account-password">Mật khẩu</label>
      <input id="account-password" name="password" [(ngModel)]="form.password" (ngModelChange)="loi=''"
       type="password" placeholder="Tối thiểu 8 ký tự" required minlength="8"
       maxlength="100" autocomplete="new-password">
     </div>
     <div class="form-group">
      <label for="account-confirm-password">Xác nhận mật khẩu</label>
      <input id="account-confirm-password" name="confirmPassword" [(ngModel)]="confirmPassword" (ngModelChange)="loi=''"
       type="password" placeholder="Nhập lại mật khẩu" required maxlength="100"
       autocomplete="new-password">
     </div>
     <div class="form-group">
      <label for="account-role">Vai trò</label>
      <select id="account-role" name="accountRole" [(ngModel)]="newRole" (ngModelChange)="loi=''" required>
       <option value="" disabled>Chọn vai trò</option>
       <option value="STAFF">Thủ thư</option>
       <option value="ADMIN">Quản trị viên</option>
      </select>
     </div>
    </ng-container>

    <label *ngIf="dangSua" class="check">
     <input type="checkbox" name="isActive" [(ngModel)]="form.isActive" (ngModelChange)="loi=''" [disabled]="isSelf(id)">
     <span>Tài khoản đang hoạt động</span>
    </label>

    <p class="msg form-message" *ngIf="loi" role="alert">{{loi}}</p>

    <div class="modal-footer">
     <button type="button" class="btn-cancel" [disabled]="saving" (click)="hien=false; loi=''">Hủy</button>
     <button type="submit" class="btn-primary" [disabled]="saving">
      {{saving ? 'Đang lưu...' : 'Lưu thông tin'}}
     </button>
    </div>

   </form>
  </div>

 </div>
 `,

 styles: [`
 * { box-sizing: border-box; }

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

 .btn-primary span {
  font-size: 18px;
  margin-right: 5px;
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
  background: #fff;
 }

 .search-box:focus-within {
  border-color: #0f9d9a;
  box-shadow: 0 0 0 3px #0f9d9a15;
 }

 .search-icon {
  color: #8492a6;
  font-size: 23px;
 }

 input {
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
  font-weight: 600;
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
  background: #fff0ef;
  color: #c0392b;
 }

 .status.off .status-dot {
  background: #d94c43;
 }

 .action-col {
  text-align: center;
 }

 .btn-edit {
  background: #edf3f9;
  color: #17365d;
  border: none;
  border-radius: 7px;
  padding: 7px 15px;
  font-size: 12px;
 }

 .btn-remove, .btn-unlock {
  border: none; border-radius: 7px; padding: 7px 12px;
  font-size: 12px; margin-left: 6px; cursor: pointer;
 }
 .btn-remove { color: #b42318; background: #fff0ef; }
 .btn-unlock { color: #168052; background: #e8f6ef; }
 button:disabled { opacity: .55; cursor: not-allowed; }
 .success-message {
  background: #e8f6ef; color: #168052;
  padding: 12px; border-radius: 8px; margin: 0 0 14px;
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
  max-height: calc(100dvh - 32px);
  overflow-y: auto;
  display: grid;
  gap: 17px;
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
  font: inherit;
  color: inherit;
  background: #fff;
  outline: none;
  width: 100%;
  padding: 12px;
  border: 1px solid #dce5ed;
  border-radius: 8px;
 }

 .form-group input:focus,
 .form-group select:focus {
  border-color: #0f9d9a;
  box-shadow: 0 0 0 3px #0f9d9a15;
 }

 .check {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 13px;
  color: #334155;
 }

 .check input {
  accent-color: #0f9d9a;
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

 .msg {
  color: #c0392b;
  font-size: 13px;
  margin: 0;
 }

 .form-message {
  padding: 11px 13px;
  border: 1px solid #f0d2d2;
  background: #fff5f5;
  border-radius: 8px;
  line-height: 1.5;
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
 `]
})
export class TaiKhoanPage implements OnInit {
 ds: TaiKhoan[] = [];
 search = '';
 loi = '';
 hien = false;
 dangSua = false;
 id = '';
 notice = '';
 busy = false;
 saving = false;
 newRole: '' | 'ADMIN' | 'STAFF' = '';
 confirmPassword = '';

 get canManage(): boolean { return this.auth.coVaiTro('ADMIN'); }
 isSelf(id: string): boolean {
  return String(id) === String(this.auth.layNguoiDung()?.userId);
 }

 private errorText(error: any): string {
  if (error?.status === 0) return 'Không kết nối được máy chủ. Vui lòng thử lại.';
  if (error?.status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (error?.status === 403) return 'Bạn không có quyền thực hiện thao tác này.';
  const raw = error?.error?.message;
  const messages = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
  const mapped = messages.filter((m: unknown): m is string => typeof m === 'string').map((m: string) => {
   const text = m.toLowerCase();
   if (text.includes('email must be an email') || text.includes('email must be a valid email')) {
    return 'Email không hợp lệ. Vui lòng nhập đúng định dạng, ví dụ: ten@gmail.com.';
   }
   if (text.includes('email') && text.includes('longer than')) return 'Email không được vượt quá 150 ký tự.';
   if (text.includes('username already exists')) return 'Tên đăng nhập đã tồn tại. Vui lòng chọn tên khác.';
   if (text.startsWith('username')) return 'Tên đăng nhập không hợp lệ. Vui lòng kiểm tra lại.';
   if (text.startsWith('password')) return 'Mật khẩu không hợp lệ. Vui lòng kiểm tra độ dài mật khẩu.';
   if (text.startsWith('roles') || text.includes('one or more roles do not exist')) return 'Vai trò không hợp lệ. Vui lòng chọn lại.';
   if (text.includes('internal server error')) return 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.';
   return m;
  });
  return [...new Set(mapped)].join(' ') || 'Không thực hiện được thao tác. Vui lòng thử lại.';
 }

 requestRemove(user: TaiKhoan): void {
  if (!this.canManage || this.isSelf(user.userId) || this.busy) return;
  this.loi = ''; this.notice = ''; this.busy = true;
  const url = `${AUTH_API_URL}/auth/users/${encodeURIComponent(user.userId)}`;
  this.http.get<RemovalPolicy>(url + '/removal-policy').pipe(timeout({ first: 12000 })).subscribe({
   next: policy => {
    const label = policy.action === 'DELETE' ? 'XÓA VĨNH VIỄN' : 'KHÓA TÀI KHOẢN';
    if (!window.confirm(label + ' ' + user.username + '?\n' + policy.message)) {
     this.busy = false; this.cdr.detectChanges(); return;
    }
    this.http.delete<{ action: string; message: string }>(url, {
     params: { action: policy.action },
    }).pipe(timeout({ first: 15000 })).subscribe({
     next: res => {
      this.busy = false; this.notice = res.message; this.tai();
     },
     error: e => {
      this.busy = false; this.loi = this.errorText(e); this.cdr.detectChanges();
     }
    });
   },
   error: e => {
    this.busy = false; this.loi = this.errorText(e); this.cdr.detectChanges();
   }
  });
 }

 unlock(user: TaiKhoan): void {
  if (!this.canManage || this.busy || user.isActive || this.isSelf(user.userId)) return;
  if (!window.confirm('Mở khóa tài khoản ' + user.username + '?')) return;
  this.loi = ''; this.notice = ''; this.busy = true;
  this.auth.suaTaiKhoan(user.userId, { isActive: true }).pipe(timeout({ first: 12000 })).subscribe({
   next: () => {
    this.busy = false; this.notice = 'Đã mở khóa tài khoản.'; this.tai();
   },
   error: e => {
    this.busy = false; this.loi = this.errorText(e); this.cdr.detectChanges();
   }
  });
 }

 form: any = {
  username: '',
  email: '',
  password: '',
  isActive: true
 };

 constructor(
  private auth: AuthService,
  private cdr: ChangeDetectorRef,
  private http: HttpClient
 ) {}

 ngOnInit() {
  this.tai();
 }

 tai() {
  this.loi = '';

  this.auth.danhSachTaiKhoan(1, 100, this.search).subscribe({
   next: (r: any) => {
    this.ds = Array.isArray(r?.data) ? r.data : [];
    this.cdr.detectChanges();
   },
   error: (e) => {
    this.loi = this.errorText(e);
    this.cdr.detectChanges();
   }
  });
 }

 lamMoi() {
  this.search = '';
  this.tai();
 }

 moTao() {
  if (!this.canManage) return;
  this.dangSua = false;
  this.id = '';
  this.loi = '';
  this.newRole = '';
  this.confirmPassword = '';
  this.form = {
   username: '',
   email: '',
   password: '',
   isActive: true
  };
  this.hien = true;
 }

 chon(u: TaiKhoan) {
  if (!this.canManage) return;
  this.dangSua = true;
  this.id = u.userId;
  this.loi = '';
  this.newRole = '';
  this.confirmPassword = '';
  this.form = {
   username: u.username,
   email: u.email || '',
   isActive: u.isActive
  };
  this.hien = true;
 }

 luu() {
  if (!this.canManage || this.saving) return;
  this.loi = '';
  this.notice = '';

  const username = String(this.form.username ?? '').trim();
  const email = String(this.form.email ?? '').trim();
  this.form.username = username;
  this.form.email = email;

  if (!/^[a-zA-Z0-9._-]{3,50}$/.test(username)) {
   this.loi = 'Tên đăng nhập từ 3–50 ký tự, chỉ gồm chữ, số, dấu chấm, gạch dưới hoặc gạch ngang.';
   return;
  }
  if (!email && !this.dangSua) {
   this.loi = 'Vui lòng nhập email.';
   return;
  }
  if (email && (email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
   this.loi = 'Email không hợp lệ. Vui lòng nhập đúng định dạng, ví dụ: ten@gmail.com.';
   return;
  }

  if (!this.dangSua) {
   if (typeof this.form.password !== 'string' || this.form.password.length < 8 || this.form.password.length > 100) {
    this.loi = 'Mật khẩu phải từ 8 đến 100 ký tự.';
    return;
   }
   if (this.form.password !== this.confirmPassword) {
    this.loi = 'Mật khẩu xác nhận không khớp.';
    return;
   }
   if (this.newRole !== 'ADMIN' && this.newRole !== 'STAFF') {
    this.loi = 'Vui lòng chọn vai trò.';
    return;
   }
  }

  const payload = {
   username,
   email,
   password: this.form.password,
   isActive: true,
   roles: [this.newRole],
  };
  const updatePayload = {
   username,
   ...(email ? { email } : {}),
   isActive: this.form.isActive,
  };
  const req = this.dangSua
   ? this.auth.suaTaiKhoan(this.id, updatePayload)
   : this.auth.taoTaiKhoan(payload);

  this.saving = true;
  req.subscribe({
   next: () => {
    this.saving = false;
    this.form.password = '';
    this.confirmPassword = '';
    this.hien = false;
    this.notice = this.dangSua ? 'Đã cập nhật tài khoản.' : 'Đã tạo tài khoản.';
    this.tai();
   },
   error: (e) => {
    this.saving = false;
    this.loi = this.errorText(e);
    this.cdr.detectChanges();
   }
  });
 }
}
