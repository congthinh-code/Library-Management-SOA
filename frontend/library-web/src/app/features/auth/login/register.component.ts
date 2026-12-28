import {
  Component, inject, signal, output, DestroyRef
} from '@angular/core';
import {
  FormBuilder, ReactiveFormsModule, Validators
} from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { timeout, finalize } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AUTH_API_URL } from '../../../core/cauhinh';

@Component({
  selector: 'app-reader-register',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <h2>Đăng ký độc giả</h2>
    <p>Tạo tài khoản để sử dụng thư viện.</p>

    <form [formGroup]="form" (ngSubmit)="submit()">
      <label>Họ và tên
        <input formControlName="fullName" placeholder="Nhập họ và tên">
      </label>

      <label>Tên đăng nhập
        <input formControlName="username" autocomplete="username"
          placeholder="Nhập tên đăng nhập">
      </label>

      <label>Email
        <input type="email" formControlName="email"
          placeholder="Nhập email">
      </label>

      <label>Số điện thoại
        <input type="tel" formControlName="phone"
          placeholder="Nhập số điện thoại (không bắt buộc)">
      </label>

      <label>Đối tượng
        <select formControlName="readerType">
          <option value="STUDENT">Sinh viên</option>
          <option value="LECTURER">Giảng viên</option>
        </select>
      </label>

      <label>Mật khẩu
        <input type="password" formControlName="password"
          autocomplete="new-password" placeholder="Tối thiểu 8 ký tự">
      </label>

      <label>Xác nhận mật khẩu
        <input type="password" formControlName="confirmPassword"
          autocomplete="new-password" placeholder="Nhập lại mật khẩu">
      </label>

      @if (message()) {
        <div class="notice" role="status">{{ message() }}</div>
      }

      <button class="primary" type="submit" [disabled]="busy()">
        {{ busy() ? 'Đang đăng ký...' : 'Đăng ký' }}
      </button>

      <button type="button" class="back" [disabled]="busy()"
        (click)="cancelled.emit()">Đã có tài khoản? Đăng nhập</button>
    </form>
  `,
  styles: [`
    h2 { color:#17365d; margin:0 0 8px; font-size:28px; }
    p { color:#64748b; margin:0 0 20px; }
    label {
      display:block; margin-bottom:12px;
      font-size:14px; font-weight:600; color:#334155;
    }
    input, select {
      display:block; width:100%; height:43px;
      border:1px solid #dbe2ea; border-radius:8px;
      padding:0 12px; box-sizing:border-box;
      margin-top:6px; background:white; font:inherit;
    }
    input:focus, select:focus {
      outline:none; border-color:#2563eb;
    }
    button {
      width:100%; border:0; border-radius:8px;
      padding:13px; cursor:pointer; font-weight:600;
    }
    .primary { background:#2563eb; color:white; }
    .back { background:transparent; color:#17365d; margin-top:10px; }
    button:disabled { opacity:.6; cursor:not-allowed; }
    .notice {
      background:#edf4ff; color:#245b9e;
      padding:12px; border-radius:8px;
      margin-bottom:12px; font-size:14px;
    }
  `]
})
export class ReaderRegisterComponent {
  private fb = inject(FormBuilder);
  private http = inject(HttpClient);
  private destroyRef = inject(DestroyRef);

  readonly registered = output<string>();
  readonly cancelled = output<void>();
  readonly busy = signal(false);
  readonly message = signal('');

  readonly form = this.fb.nonNullable.group({
    fullName: ['', [
      Validators.required, Validators.maxLength(150),
      Validators.pattern(/\S/)
    ]],
    username: ['', [
      Validators.required, Validators.minLength(3),
      Validators.maxLength(50),
      Validators.pattern(/^[a-zA-Z0-9._-]+$/)
    ]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.pattern(/^\+?[0-9]{9,15}$/)]],
    readerType: ['STUDENT', Validators.required],
    password: ['', [
      Validators.required, Validators.minLength(8),
      Validators.maxLength(72), Validators.pattern(/\S/)
    ]],
    confirmPassword: ['', Validators.required],
  });

  submit(): void {
    if (this.busy()) return;

    this.message.set('');

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.message.set('Vui lòng kiểm tra thông tin đăng ký.');
      return;
    }

    const { confirmPassword, ...data } = this.form.getRawValue();

    if (data.password !== confirmPassword) {
      this.message.set('Mật khẩu xác nhận không trùng khớp.');
      return;
    }

    this.busy.set(true);

    this.http.post(
      `${AUTH_API_URL}/auth/register`,
      {
        ...data,
        fullName: data.fullName.trim(),
        email: data.email.trim(),
        phone: data.phone.trim() || undefined,
      }
    ).pipe(
      timeout({ first: 18000 }),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(false))
    ).subscribe({
      next: () => this.registered.emit(data.username),
      error: err => {
        const msg = err?.error?.message;
        this.message.set(
          typeof msg === 'string'
            ? msg
            : 'Chưa hoàn tất đăng ký. Vui lòng kiểm tra và thử lại.'
        );
      }
    });
  }
}