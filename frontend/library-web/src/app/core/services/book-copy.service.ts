import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { CATALOG_API_URL } from '../cauhinh';
import {
  BookCopyItem,
  BookCopyStatus,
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

  // Lấy bản sao theo đầu sách
  findByBook(bookId: string): Observable<PagedResponse<BookCopyItem>> {
    return this.http.get<PagedResponse<BookCopyItem>>(
      `${CATALOG_API_URL}/books/${bookId}/copies`,
    );
  }

  // Thêm bản sao
  create(
    bookId: string,
    payload: CreateBookCopyRequest,
    _bookTitle?: string,
  ): Observable<SingleResponse<BookCopyItem>> {
    return this.http.post<SingleResponse<BookCopyItem>>(
      `${CATALOG_API_URL}/books/${bookId}/copies`,
      payload,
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
