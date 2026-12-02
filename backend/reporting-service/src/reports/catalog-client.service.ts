
import {
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

interface CatalogBooksResponse {
  data: unknown[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface CatalogCopiesStatsResponse {
  data: {
    totalCopies: number;
    availableCopies: number;
    byStatus: Record<string, number>;
  };
  message: string;
}

@Injectable()
export class CatalogClientService {
  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {}

  private getCatalogUrl(): string {
    return (
      this.configService.get<string>('CATALOG_SERVICE_URL') ||
      'http://localhost:3002'
    );
  }

  async getBooksSummary() {
    try {
      const response = await firstValueFrom(
        this.httpService.get<CatalogBooksResponse>(
          `${this.getCatalogUrl()}/books`,
          {
            params: {
              page: 1,
              limit: 1,
            },
          },
        ),
      );

      return {
        totalBooks: response.data.meta.total,
      };
    } catch {
      throw new ServiceUnavailableException(
        'Không thể lấy dữ liệu sách từ Catalog Service',
      );
    }
  }

  async getCopiesSummary() {
    try {
      const response = await firstValueFrom(
        this.httpService.get<CatalogCopiesStatsResponse>(
          `${this.getCatalogUrl()}/copies/stats`,
        ),
      );

      return response.data.data;
    } catch {
      throw new ServiceUnavailableException(
        'Không thể lấy dữ liệu bản sao từ Catalog Service',
      );
    }
  }
}
