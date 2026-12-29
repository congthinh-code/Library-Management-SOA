import { Routes } from '@angular/router';

import { LoginComponent } from './features/auth/login/login.component';
import { BookList } from './features/books/book-list/book-list';
import { BookForm } from './features/books/book-form/book-form';
import { BookDetailView } from './features/books/book-detail/book-detail';
import { CategoryList } from './features/categories/category-list/category-list';
import { AuthorList } from './features/authors/author-list/author-list';
import { BookCopyList } from './features/books/book-copy-list/book-copy-list';
import { LoanList } from './features/circulation/loan-list/loan-list';
import { LoanDetail } from './features/circulation/loan-detail/loan-detail';
import { ReturnCreate } from './features/circulation/return-create/return-create';
import { ReturnList } from './features/circulation/return-list/return-list';
import { ReturnDetail } from './features/circulation/return-detail/return-detail';
import { RenewalList } from './features/circulation/renewal-list/renewal-list';
import { ReservationList } from './features/circulation/reservation-list/reservation-list';
import { ViolationList } from './features/circulation/violation-list/violation-list';
import { FineList } from './features/circulation/fine-list/fine-list';
import { ReportDashboard } from './features/reports/report-dashboard/report-dashboard';

import { TongQuan } from './pages/tongquan';
import { HoatDongDocGia } from './pages/hoatdongdocgia';
import { TraCuuSach } from './pages/tracuusach';
import { TaiKhoanPage } from './pages/taikhoan';
import { DocGia } from './pages/docgia';
import { Khung } from './pages/khung';
import { HoSoCaNhan } from './pages/hosocanhan';
import { KhongCoQuyen } from './pages/khongcoquyen';

import {
  authGuard,
  daDangNhapGuard,
  roleGuard
} from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    component: LoginComponent,
    canActivate: [daDangNhapGuard]
  },
  // Các trang quản lý Catalog và Reporting chỉ dành cho ADMIN/STAFF.
  {
    path: 'books',
    component: Khung,
    canActivate: [roleGuard],
    data: { roles: ['ADMIN', 'STAFF'] },
    children: [
      { path: '', component: BookList },
      { path: 'new', component: BookForm },
      { path: ':id', component: BookDetailView },
      { path: ':id/edit', component: BookForm }
    ]
  },
  {
    path: 'categories',
    component: Khung,
    canActivate: [roleGuard],
    data: { roles: ['ADMIN', 'STAFF'] },
    children: [{ path: '', component: CategoryList }]
  },
  {
    path: 'authors',
    component: Khung,
    canActivate: [roleGuard],
    data: { roles: ['ADMIN', 'STAFF'] },
    children: [{ path: '', component: AuthorList }]
  },
  {
    path: 'book-copies',
    component: Khung,
    canActivate: [roleGuard],
    data: { roles: ['ADMIN', 'STAFF'] },
    children: [{ path: '', component: BookCopyList }]
  },
  {
    path: 'reports',
    component: Khung,
    canActivate: [roleGuard],
    data: { roles: ['ADMIN', 'STAFF'] },
    children: [{ path: '', component: ReportDashboard }]
  },
  {
    path: '',
    component: Khung,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'home', pathMatch: 'full' },

      { path: 'home', component: TongQuan },

      {
        path: 'admin',
        component: TongQuan,
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] }
      },
      {
        path: 'staff',
        component: TongQuan,
        canActivate: [roleGuard],
        data: { roles: ['STAFF'] }
      },
      {
        path: 'reader',
        component: TongQuan,
        canActivate: [roleGuard],
        data: { roles: ['READER'] }
      },
      {
        path: 'tra-cuu-sach',
        component: TraCuuSach,
        canActivate: [roleGuard],
        data: { roles: ['READER'] }
      },
      {
        path: 'tai-khoan',
        component: TaiKhoanPage,
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'STAFF'] }
      },
      {
        path: 'doc-gia',
        component: DocGia,
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'STAFF'] }
      },
      {
        path: 'circulation/loans',
        component: LoanList,
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'STAFF'] }
      },
      {
        path: 'circulation/loans/:id',
        component: LoanDetail,
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'STAFF'] }
      },
      {
        path: 'circulation/returns/new',
        component: ReturnCreate,
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'STAFF'] }
      },
      {
        path: 'circulation/returns',
        component: ReturnList,
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'STAFF'] }
      },
      {
        path: 'circulation/returns/:id',
        component: ReturnDetail,
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'STAFF'] }
      },
      {
        path: 'circulation/renewals',
        component: RenewalList,
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'STAFF'] }
      },
      {
        path: 'circulation/reservations',
        component: ReservationList,
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'STAFF'] }
      },
      {
        path: 'circulation/violations',
        component: ViolationList,
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'STAFF'] }
      },
      {
        path: 'circulation/fines',
        component: FineList,
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'STAFF'] }
      },
      {
        path: 'sach-dang-muon',
        component: HoatDongDocGia,
        canActivate: [roleGuard],
        data: { roles: ['READER'], view: 'loans' }
      },
      {
        path: 'gia-han-cua-toi',
        component: HoatDongDocGia,
        canActivate: [roleGuard],
        data: { roles: ['READER'], view: 'renewals' }
      },
      {
        path: 'dat-truoc-cua-toi',
        component: HoatDongDocGia,
        canActivate: [roleGuard],
        data: { roles: ['READER'], view: 'reservations' }
      },
      {
        path: 'vi-pham-cua-toi',
        component: HoatDongDocGia,
        canActivate: [roleGuard],
        data: { roles: ['READER'], view: 'violations' }
      },
      {
        path: 'khoan-phat-cua-toi',
        component: HoatDongDocGia,
        canActivate: [roleGuard],
        data: { roles: ['READER'], view: 'fines' }
      },
      {
        path: 'ho-so',
        component: HoSoCaNhan,
        canActivate: [roleGuard],
        data: { roles: ['READER'] }
      },
      {
        path: 'khong-co-quyen',
        component: KhongCoQuyen
      }
    ]
  },
  { path: '**', redirectTo: '' }
];
