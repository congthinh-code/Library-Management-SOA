
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { CATALOG_API_URL } from '../cauhinh';
import {
  AuthorItem,
  CreateAuthorRequest,
  PagedResponse,
  SingleResponse,
  MessageResponse,
} from '../models/catalog.model';

interface AuthorApiResponse {
  data: AuthorItem[];
  total: number;
}

@Injectable({ providedIn: 'root' })
export class AuthorService {
  private readonly baseUrl = `${CATALOG_API_URL}/authors`;

  constructor(private readonly http: HttpClient) {}

  findAll(
    page = 1,
    limit = 10,
    search?: string,
  ): Observable<PagedResponse<AuthorItem>> {
    let params = new HttpParams();

    if (search?.trim()) {
      params = params.set('search', search.trim());
    }

    return this.http.get<AuthorApiResponse>(this.baseUrl, { params }).pipe(
      map((res) => {
        const authors = res.data ?? [];
        const total = res.total ?? authors.length;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const start = (page - 1) * limit;

        return {
          data: authors.slice(start, start + limit),
          meta: {
            page,
            limit,
            total,
            totalPages,
          },
        };
      }),
    );
  }

  findOne(id: string): Observable<SingleResponse<AuthorItem>> {
    return this.http.get<SingleResponse<AuthorItem>>(`${this.baseUrl}/${id}`);
  }

  create(payload: CreateAuthorRequest): Observable<SingleResponse<AuthorItem>> {
    return this.http.post<SingleResponse<AuthorItem>>(this.baseUrl, payload);
  }

  update(
    id: string,
    payload: Partial<CreateAuthorRequest>,
  ): Observable<SingleResponse<AuthorItem>> {
    return this.http.patch<SingleResponse<AuthorItem>>(
      `${this.baseUrl}/${id}`,
      payload,
    );
  }

  delete(id: string): Observable<MessageResponse> {
    return this.http.delete<MessageResponse>(`${this.baseUrl}/${id}`);
  }
}
