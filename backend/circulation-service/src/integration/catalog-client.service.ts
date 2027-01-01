import { HttpService } from '@nestjs/axios';
import {
  BadGatewayException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';

export interface BookCopyInfo {
  id: string | number;
  bookId: string | number;
  barcode?: string;
  copyCode?: string;
  status: string;
}

export interface BookAvailabilityInfo {
  bookId: string;
  title?: string;
  totalCopies: number;
  availableCopies: number;
}

@Injectable()
export class CatalogClientService {
  private readonly logger = new Logger(CatalogClientService.name);
  private readonly baseUrl: string;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.baseUrl = this.configService.get<string>(
      'CATALOG_SERVICE_URL',
      'http://localhost:3002',
    );
  }

  async getBookAvailability(
    bookId: string,
    authHeader?: string,
  ): Promise<BookAvailabilityInfo> {
    try {
      const headers: Record<string, string> = {};
      if (authHeader) {
        headers['Authorization'] = authHeader;
      }

      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/books/${bookId}`, {
          headers,
          timeout: 5000,
        }),
      );

      const raw = response.data?.data ?? response.data;
      const resolvedBookId = raw?.id ?? raw?.book_id ?? raw?.bookId;

      if (!raw || resolvedBookId === undefined || resolvedBookId === null) {
        throw new NotFoundException(
          `Không tìm thấy đầu sách với ID = ${bookId}.`,
        );
      }

      // Kiểm tra danh sách bản sao hoặc thống kê số lượng khả dụng trả về từ GET /books/:id
      const copiesList: Array<Record<string, any>> | null = Array.isArray(
        raw.copies,
      )
        ? raw.copies
        : Array.isArray(raw.bookCopies)
          ? raw.bookCopies
          : null;

      if (copiesList !== null) {
        const availableCount = copiesList.filter(
          (c) => String(c.status || '').toUpperCase() === 'AVAILABLE',
        ).length;

        return {
          bookId: String(resolvedBookId),
          title: raw.title,
          totalCopies: copiesList.length,
          availableCopies: availableCount,
        };
      }

      if (
        raw.availableCopies !== undefined &&
        raw.totalCopies !== undefined
      ) {
        return {
          bookId: String(resolvedBookId),
          title: raw.title,
          totalCopies: Number(raw.totalCopies),
          availableCopies: Number(raw.availableCopies),
        };
      }

      // Catalog hiện tách danh sách bản sao ra endpoint riêng.
      const copyResponse = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/books/${bookId}/copies`, {
          headers,
          timeout: 5000,
        }),
      );
      const bookCopies = copyResponse.data?.data ?? copyResponse.data;
      if (!Array.isArray(bookCopies)) {
        throw new BadGatewayException('Catalog Service không trả về danh sách bản sao hợp lệ.');
      }
      return {
        bookId: String(resolvedBookId),
        title: raw.title,
        totalCopies: bookCopies.length,
        availableCopies: bookCopies.filter(
          (c) => String(c.status || '').toUpperCase() === 'AVAILABLE',
        ).length,
      };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadGatewayException
      ) {
        throw error;
      }

      const axiosError = error as AxiosError;
      if (axiosError.response?.status === 404) {
        throw new NotFoundException(
          `Không tìm thấy đầu sách với ID = ${bookId}.`,
        );
      }

      this.logger.error(
        `Lỗi kết nối Catalog Service khi kiểm tra bookId=${bookId}: ${axiosError.message}`,
      );
      throw new BadGatewayException(
        'Không thể kiểm tra thông tin đầu sách từ Catalog Service.',
      );
    }
  }

  /** ID các bản sao đang ở trên kệ của một đầu sách. */
  async getAvailableCopyIds(bookId: string, authHeader?: string): Promise<string[]> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/books/${bookId}/copies`, {
          headers: authHeader ? { Authorization: authHeader } : {},
          timeout: 5000,
        }),
      );
      const copies: BookCopyInfo[] = response.data?.data ?? response.data;
      if (!Array.isArray(copies)) throw new Error('dữ liệu bản sao không hợp lệ');
      return copies
        .filter((copy) => String(copy.status).toUpperCase() === 'AVAILABLE')
        .map((copy) => String(copy.id));
    } catch (error) {
      this.logger.error(
        `Lỗi lấy bản sao của bookId=${bookId} từ Catalog Service: ${(error as Error).message}`,
      );
      throw new BadGatewayException('Không thể kiểm tra bản sao sách từ Catalog Service.');
    }
  }

  async getCopyById(
    bookCopyId: string,
    authHeader?: string,
  ): Promise<BookCopyInfo> {
    try {
      const headers: Record<string, string> = {};
      if (authHeader) {
        headers['Authorization'] = authHeader;
      }

      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/copies/${bookCopyId}`, {
          headers,
          timeout: 5000,
        }),
      );

      const copy: BookCopyInfo = response.data?.data ?? response.data;

      if (!copy || !copy.id) {
        throw new NotFoundException(
          `Không tìm thấy bản sao sách với ID = ${bookCopyId}.`,
        );
      }

      if (!copy.bookId) {
        throw new BadGatewayException(
          `Dữ liệu bản sao sách (ID: ${bookCopyId}) từ Catalog Service thiếu bookId.`,
        );
      }

      return copy;
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadGatewayException
      ) {
        throw error;
      }

      const axiosError = error as AxiosError;
      if (axiosError.response?.status === 404) {
        throw new NotFoundException(
          `Không tìm thấy bản sao sách với ID = ${bookCopyId}.`,
        );
      }

      this.logger.error(
        `Lỗi kết nối Catalog Service khi lấy bookCopyId=${bookCopyId}: ${axiosError.message}`,
      );
      throw new BadGatewayException(
        'Không thể kiểm tra thông tin bản sao sách từ Catalog Service.',
      );
    }
  }

  async getAndValidateCopy(
    bookCopyId: string,
    authHeader?: string,
  ): Promise<BookCopyInfo> {
    const copy = await this.getCopyById(bookCopyId, authHeader);
    const currentStatus = (copy.status || '').toUpperCase();
    if (currentStatus !== 'AVAILABLE') {
      throw new ConflictException(
        `Bản sao sách (ID: ${bookCopyId}) hiện có trạng thái [${currentStatus}], không thể cho mượn.`,
      );
    }
    return copy;
  }

  async updateCopyStatus(
    bookCopyId: string,
    status: 'BORROWED' | 'AVAILABLE' | 'RESERVED' | 'DAMAGED' | 'LOST',
    authHeader?: string,
  ): Promise<void> {
    try {
      const headers: Record<string, string> = {};
      if (authHeader) {
        headers['Authorization'] = authHeader;
      }

      await firstValueFrom(
        this.httpService.patch(
          `${this.baseUrl}/copies/${bookCopyId}/status`,
          { status },
          { headers, timeout: 5000 },
        ),
      );
    } catch (error) {
      const axiosError = error as AxiosError;
      this.logger.error(
        `Lỗi cập nhật trạng thái bản sao bookCopyId=${bookCopyId} -> ${status}: ${axiosError.message}`,
      );
      throw new BadGatewayException(
        `Không thể cập nhật trạng thái bản sao sách (ID: ${bookCopyId}) trên Catalog Service.`,
      );
    }
  }
}