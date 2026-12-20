import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { AuthService } from '../athu';

export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const token = authService.layToken();

  // Tự động đính kèm JWT vào request
  const authReq = token
    ? req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`
        }
      })
    : req;

  return next(authReq).pipe(
    catchError((error: HttpErrorResponse) => {

      // Không chuyển hướng khi đăng nhập sai tài khoản hoặc mật khẩu
      const isLoginRequest = req.url.includes('/auth/login');

      if (error.status === 401 && !isLoginRequest) {
        // Token hết hạn hoặc không hợp lệ
        authService.xoaPhien();
        router.navigateByUrl('/login');
      }

      if (error.status === 403) {
        // Đã đăng nhập nhưng không đủ quyền
        router.navigateByUrl('/khong-co-quyen');
      }

      return throwError(() => error);
    })
  );
};
