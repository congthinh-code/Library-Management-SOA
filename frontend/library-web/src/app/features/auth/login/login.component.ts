import { Component, DestroyRef, inject, signal } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, from, switchMap, timeout, TimeoutError } from 'rxjs';
import { AuthService } from '../../../core/athu';
import { ReaderRegisterComponent } from './register.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, ReaderRegisterComponent],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss'
})
export class LoginComponent {
  registerMode = false;
  registrationMessage = '';

  finishRegistration(username: string): void {
    this.loginForm.patchValue({ username, password: '' });
    this.registrationMessage = 'Đăng ký thành công! Vui lòng đăng nhập.';
    this.registerMode = false;
  }

  submitted = false;

  private readonly loadingState = signal(false);
  private readonly messageState = signal('');
  private readonly destroyRef = inject(DestroyRef);

  get isLoading(): boolean {
    return this.loadingState();
  }

  get message(): string {
    return this.messageState();
  }

  loginForm;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router
  ) {
    this.loginForm = this.fb.group({
      username: ['', [
        Validators.required,
        Validators.pattern(/.*\S.*/)
      ]],
      password: ['', [
        Validators.required,
        Validators.pattern(/.*\S.*/)
      ]]
    });
  }

  get username() {
    return this.loginForm.get('username');
  }

  get password() {
    return this.loginForm.get('password');
  }

  onSubmit(): void {
    if (this.isLoading) return;

    this.submitted = true;
    this.messageState.set('');

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    const username = this.loginForm.value.username ?? '';
    const password = this.loginForm.value.password ?? '';

    this.loadingState.set(true);

    this.authService.dangNhap(username, password).pipe(
      timeout({ first: 15000 }),

      switchMap(res => {
        const roles = res.data.user.roles;

        const route = roles.includes('ADMIN') ? '/admin'
          : roles.includes('STAFF') ? '/staff'
          : roles.includes('READER') ? '/reader'
          : '/khong-co-quyen';

        return from(this.router.navigateByUrl(route));
      }),

      takeUntilDestroyed(this.destroyRef),

      finalize(() => {
        this.loadingState.set(false);
      })

    ).subscribe({
      next: navigated => {
        if (!navigated) {
          this.authService.xoaPhien();
          this.messageState.set(
            'Không thể chuyển trang. Vui lòng thử lại.'
          );
        }
      },

      error: (error: unknown) => {
        if (error instanceof TimeoutError) {
          this.messageState.set(
            'Máy chủ phản hồi quá lâu. Vui lòng thử lại.'
          );
        } else if (error instanceof HttpErrorResponse) {
          if (error.status === 401) {
            this.messageState.set(
              'Tên đăng nhập hoặc mật khẩu không chính xác.'
            );
          } else if (error.status === 0) {
            this.messageState.set(
              'Không thể kết nối đến máy chủ.'
            );
          } else if (error.status === 403) {
            this.messageState.set(
              'Tài khoản không có quyền đăng nhập.'
            );
          } else if (error.status === 429) {
            this.messageState.set(
              'Quá nhiều yêu cầu. Vui lòng thử lại sau.'
            );
          } else if (error.status >= 500) {
            this.messageState.set(
              'Máy chủ đang gặp lỗi. Vui lòng thử lại sau.'
            );
          } else {
            const message = error.error?.message;

            this.messageState.set(
              typeof message === 'string' && message
                ? message
                : 'Đăng nhập không thành công. Vui lòng kiểm tra lại.'
            );
          }
        } else {
          this.authService.xoaPhien();

          this.messageState.set(
            'Không thể hoàn tất đăng nhập. Vui lòng thử lại.'
          );
        }
      }
    });
  }
}