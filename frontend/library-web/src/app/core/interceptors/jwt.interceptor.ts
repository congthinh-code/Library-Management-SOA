import {
  HttpInterceptorFn,
  HttpErrorResponse
} from '@angular/common/http';

import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../athu';

export const jwtInterceptor: HttpInterceptorFn = (req, next) => {

  // Không gắn token cũ vào API đăng nhập.
  if (req.url.split('?')[0].endsWith('/auth/login')) {
    return next(req);
  }

  const authService = inject(AuthService);
  const router = inject(Router);
  const token = authService.layToken();

  const authReq = token
    ? req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`
        }
      })
    : req;

  return next(authReq).pipe(
    catchError((error: HttpErrorResponse) => {

      const currentToken = authService.layToken();

      // Request cũ không được làm đăng xuất phiên mới.
      if (currentToken && currentToken !== token) {
        return throwError(() => error);
      }

      if (error.status === 401) {
        authService.xoaPhien();

        if (router.url !== '/login') {
          void router.navigateByUrl('/login');
        }

      } else if (error.status === 403) {

        if (router.url !== '/khong-co-quyen') {
          void router.navigateByUrl('/khong-co-quyen');
        }
      }

      return throwError(() => error);
    })
  );
};