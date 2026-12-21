import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';

import { CATALOG_API_URL } from '../cauhinh';
import {
  BookCopyItem,
  BookCopyStatus,
  BookItem,
  CreateBookCopyRequest,
  MessageResponse,
  PagedResponse,
  SingleResponse,
} from '../models/catalog.model';

@Injectable({ providedIn: 'root' })
export class BookCopyService {
  constructor(private readonly http: HttpClient) {}

  // Lấy toàn bộ bản sao từ database
  findAll(): Observable<PagedResponse<BookCopyItem>> {
    return this.http.get<PagedResponse<BookCopyItem>>(
      `${CATALOG_API_URL}/copies`,
    );
  }

  // Fallback lấy bản sao theo từng đầu sách nếu service chưa cập nhật endpoint GET /copies
  findAllAcrossBooks(books: BookItem[]): Observable<BookCopyItem[]> {
    if (books.length === 0) {
      return of([]);
    }

    return forkJoin(
      books.map((book) =>
        this.findByBook(book.id).pipe(
          map((res) =>
            (res.data ?? []).map((copy) => ({
              ...copy,
              bookTitle: copy.bookTitle ?? book.title,
            })),
          ),
          catchError(() => of([] as BookCopyItem[])),
        ),
      ),
    ).pipe(map((lists) => lists.flat()));
  }

  // Lấy bản sao theo đầu sách
  findByBook(bookId: string): Observable<PagedResponse<BookCopyItem>> {
    return this.http.get<PagedResponse<BookCopyItem>>(
      `${CATALOG_API_URL}/books/${bookId}/copies`,
    );
  }

  // Thêm bản sao (nếu trạng thái ban đầu khác AVAILABLE thì cập nhật tiếp trạng thái)
  create(
    bookId: string,
    payload: CreateBookCopyRequest,
    _bookTitle?: string,
  ): Observable<SingleResponse<BookCopyItem>> {
    return this.http
      .post<SingleResponse<BookCopyItem>>(
        `${CATALOG_API_URL}/books/${bookId}/copies`,
        { copyCode: payload.copyCode },
      )
      .pipe(
        switchMap((res) => {
          if (payload.status && payload.status !== 'AVAILABLE' && res.data?.id) {
            return this.updateStatus(res.data.id, payload.status).pipe(
              map(() => ({
                data: { ...res.data, status: payload.status! },
                message: res.message,
              })),
            );
          }
          return of(res);
        }),
      );
  }

  // Cập nhật trạng thái
  updateStatus(
    copyId: string,
    status: BookCopyStatus,
  ): Observable<MessageResponse> {
    return this.http.patch<MessageResponse>(
      `${CATALOG_API_URL}/copies/${copyId}/status`,
      { status },
    );
  }

  // Xóa bản sao
  delete(copyId: string): Observable<MessageResponse> {
    return this.http.delete<MessageResponse>(
      `${CATALOG_API_URL}/copies/${copyId}`,
    );
  }
}
