import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { AUTH_API_URL } from './cauhinh';
import { TaiKhoan, NguoiDung } from './models';

interface DangNhapResponse {
  data: {
    accessToken: string;
    tokenType: string;
    user: NguoiDung;
  };
  message: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly tokenKey = 'library_access_token';
  private readonly userKey = 'library_current_user';

  private cachedToken: string | null = null;
  private cachedExpiry = 0;
  private cachedUserRaw: string | null = null;
  private cachedUser: NguoiDung | null = null;

  constructor(private http: HttpClient) {}

  dangNhap(
    username: string,
    password: string
  ): Observable<DangNhapResponse> {
    return this.http.post<DangNhapResponse>(
      `${AUTH_API_URL}/auth/login`,
      { username, password }
    ).pipe(
      tap(res => {
        const token = res?.data?.accessToken;
        const user = res?.data?.user;

        if (!this.tokenConHan(token) || !this.nguoiDungHopLe(user)) {
          throw new Error(
            'Phản hồi đăng nhập không đúng định dạng hoặc token đã hết hạn.'
          );
        }

        try {
          localStorage.setItem(this.tokenKey, token);
          localStorage.setItem(this.userKey, JSON.stringify(user));
        } catch (error) {
          this.xoaPhien();
          throw error;
        }
      })
    );
  }

  private tokenConHan(token: unknown): token is string {
    if (typeof token !== 'string') return false;

    if (token === this.cachedToken) {
      return this.cachedExpiry > Date.now();
    }

    try {
      const parts = token.split('.');

      if (parts.length !== 3 || parts.some(part => !part)) {
        return false;
      }

      const base64 = parts[1]
        .replace(/-/g, '+')
        .replace(/_/g, '/');

      const payload = JSON.parse(
        atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))
      );

      if (
        typeof payload.exp !== 'number' ||
        !Number.isFinite(payload.exp)
      ) {
        return false;
      }

      this.cachedToken = token;
      this.cachedExpiry = payload.exp * 1000;

      return this.cachedExpiry > Date.now();

    } catch {
      return false;
    }
  }

  private nguoiDungHopLe(user: unknown): user is NguoiDung {
    if (!user || typeof user !== 'object') return false;

    const value = user as Partial<NguoiDung>;

    return typeof value.username === 'string'
      && typeof value.userId === 'string'
      && Array.isArray(value.roles)
      && value.roles.every(role => typeof role === 'string');
  }

  layToken(): string | null {
    try {
      const token = localStorage.getItem(this.tokenKey);

      if (this.tokenConHan(token)) return token;

      if (token) this.xoaPhien();

      return null;
    } catch {
      return null;
    }
  }

  layNguoiDung(): NguoiDung | null {
    if (!this.layToken()) return null;

    try {
      const raw = localStorage.getItem(this.userKey);

      if (raw && raw === this.cachedUserRaw && this.cachedUser) {
        return this.cachedUser;
      }

      const user = raw ? JSON.parse(raw) : null;

      if (this.nguoiDungHopLe(user)) {
        this.cachedUserRaw = raw;
        this.cachedUser = user;

        return user;
      }
    } catch {
      // Dữ liệu cũ hoặc không đọc được.
    }

    this.xoaPhien();

    return null;
  }

  coVaiTro(...roles: string[]): boolean {
    const current = this.layNguoiDung()?.roles ?? [];

    return roles.some(role => current.includes(role));
  }

  daDangNhap(): boolean {
    return !!this.layNguoiDung();
  }

  layThongTinHienTai() {
    return this.http.get<any>(
      `${AUTH_API_URL}/auth/me`
    );
  }

  dangXuat(): Observable<any> {
    return this.http.post(
      `${AUTH_API_URL}/auth/logout`, {}
    ).pipe(
      tap(() => this.xoaPhien())
    );
  }

  xoaPhien(): void {
    this.cachedToken = null;
    this.cachedExpiry = 0;
    this.cachedUserRaw = null;
    this.cachedUser = null;

    try {
      localStorage.removeItem(this.tokenKey);
      localStorage.removeItem(this.userKey);
    } catch {
      // Không làm treo giao diện khi localStorage bị chặn.
    }
  }

  danhSachTaiKhoan(page = 1, limit = 20, search = '') {
    return this.http.get<any>(
      `${AUTH_API_URL}/auth/users`,
      {
        params: {
          page: String(page),
          limit: String(limit),
          search
        }
      }
    );
  }

  taoTaiKhoan(data: {
    username: string;
    email: string;
    password: string;
  }) {
    return this.http.post<TaiKhoan>(
      `${AUTH_API_URL}/auth/users`, data
    );
  }

  suaTaiKhoan(id: string, data: {
    username?: string;
    email?: string;
    password?: string;
    isActive?: boolean;
  }) {
    return this.http.patch<TaiKhoan>(
      `${AUTH_API_URL}/auth/users/${id}`,
      data
    );
  }

  layVaiTro() {
    return this.http.get<any>(
      `${AUTH_API_URL}/auth/roles`
    );
  }

  ganVaiTro(id: string, roles: string[]) {
    return this.http.post(
      `${AUTH_API_URL}/auth/users/${id}/roles`,
      { roles }
    );
  }
}