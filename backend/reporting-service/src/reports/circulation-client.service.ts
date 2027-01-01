
import {
  ForbiddenException,
  HttpException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import type { AxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';

interface PaginatedResponse<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface ViolationRecord {
  violationType: string;
  status: string;
}

interface FineRecord {
  amount: number | string;
  paidAmount: number | string;
  status: string;
}

@Injectable()
export class CirculationClientService {
  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {}

  private getCirculationUrl(): string {
    return (
      this.configService.get<string>('CIRCULATION_SERVICE_URL') ||
      'http://localhost:3004/api/v1'
    );
  }

  // Dùng token của người đang xem báo cáo, để Circulation Service kiểm tra vai trò.
  private getAuthHeaders(authHeader?: string) {
    if (!authHeader) {
      throw new UnauthorizedException('Vui lòng đăng nhập.');
    }

    return { Authorization: authHeader };
  }

  private toHttpError(error: unknown, message: string): HttpException {
    if (error instanceof HttpException) return error;

    const status = (error as AxiosError).response?.status;
    if (status === 401) {
      return new UnauthorizedException('Phiên đăng nhập không hợp lệ.');
    }
    if (status === 403) {
      return new ForbiddenException('Chỉ thủ thư hoặc quản trị viên được xem báo cáo.');
    }
    return new ServiceUnavailableException(message);
  }

  async getReturnsSummary(authHeader?: string): Promise<{ totalReturns: number }> {
    try {
      const response = await firstValueFrom(
        this.httpService.get<PaginatedResponse<unknown>>(
          `${this.getCirculationUrl()}/returns`,
          {
            params: { page: 1, limit: 1 },
            headers: this.getAuthHeaders(authHeader),
          },
        ),
      );

      return {
        totalReturns: response.data.meta.total,
      };
    } catch (error) {
      throw this.toHttpError(
        error,
        'Unable to retrieve return statistics from Circulation Service',
      );
    }
  }

  async getLoansSummary(authHeader?: string): Promise<{ totalLoans: number }> {
    try {
      const response = await firstValueFrom(
        this.httpService.get<PaginatedResponse<unknown>>(
          `${this.getCirculationUrl()}/loans`,
          {
            params: { page: 1, limit: 1 },
            headers: this.getAuthHeaders(authHeader),
          },
        ),
      );

      return {
        totalLoans: response.data.meta.total,
      };
    } catch (error) {
      throw this.toHttpError(
        error,
        'Unable to retrieve loan statistics from Circulation Service',
      );
    }
  }

  async getOverdueSummary(authHeader?: string) {
    try {
      const response = await firstValueFrom(
        this.httpService.get<PaginatedResponse<unknown>>(
          `${this.getCirculationUrl()}/loans`,
          {
            params: {
              page: 1,
              limit: 1,
              overdueOnly: true,
            },
            headers: this.getAuthHeaders(authHeader),
          },
        ),
      );

      return {
        totalOverdueLoans: response.data.meta.total,
      };
    } catch (error) {
      throw this.toHttpError(
        error,
        'Unable to retrieve overdue statistics from Circulation Service',
      );
    }
  }

  async getViolationsSummary(authHeader?: string) {
    try {
      const firstPage = await firstValueFrom(
        this.httpService.get<PaginatedResponse<ViolationRecord>>(
          `${this.getCirculationUrl()}/violations`,
          {
            params: { page: 1, limit: 100 },
            headers: this.getAuthHeaders(authHeader),
          },
        ),
      );

      const violations = [...firstPage.data.data];

      for (
        let page = 2;
        page <= firstPage.data.meta.totalPages;
        page++
      ) {
        const response = await firstValueFrom(
          this.httpService.get<PaginatedResponse<ViolationRecord>>(
            `${this.getCirculationUrl()}/violations`,
            {
              params: { page, limit: 100 },
              headers: this.getAuthHeaders(authHeader),
            },
          ),
        );

        violations.push(...response.data.data);
      }

      const byType: Record<string, number> = {};
      const byStatus: Record<string, number> = {};

      for (const violation of violations) {
        byType[violation.violationType] =
          (byType[violation.violationType] || 0) + 1;

        byStatus[violation.status] =
          (byStatus[violation.status] || 0) + 1;
      }

      return {
        totalViolations: firstPage.data.meta.total,
        byType,
        byStatus,
      };
    } catch (error) {
      throw this.toHttpError(
        error,
        'Unable to retrieve violation statistics from Circulation Service',
      );
    }
  }

  async getFinesSummary(authHeader?: string) {
    try {
      const firstPage = await firstValueFrom(
        this.httpService.get<PaginatedResponse<FineRecord>>(
          `${this.getCirculationUrl()}/fines`,
          {
            params: { page: 1, limit: 100 },
            headers: this.getAuthHeaders(authHeader),
          },
        ),
      );

      const fines = [...firstPage.data.data];

      for (
        let page = 2;
        page <= firstPage.data.meta.totalPages;
        page++
      ) {
        const response = await firstValueFrom(
          this.httpService.get<PaginatedResponse<FineRecord>>(
            `${this.getCirculationUrl()}/fines`,
            {
              params: { page, limit: 100 },
              headers: this.getAuthHeaders(authHeader),
            },
          ),
        );

        fines.push(...response.data.data);
      }

      let totalFineAmount = 0;
      let totalPaidAmount = 0;
      let totalOutstandingAmount = 0;
      let unpaidFines = 0;
      let paidFines = 0;
      let waivedFines = 0;

      for (const fine of fines) {
        const amount = Number(fine.amount) || 0;
        const paidAmount = Number(fine.paidAmount) || 0;

        totalFineAmount += amount;

        if (fine.status === 'WAIVED') {
          waivedFines++;
          continue;
        }

        totalPaidAmount += paidAmount;
        totalOutstandingAmount += Math.max(0, amount - paidAmount);

        if (
          fine.status === 'UNPAID' ||
          fine.status === 'PARTIALLY_PAID'
        ) {
          unpaidFines++;
        }

        if (fine.status === 'PAID') {
          paidFines++;
        }
      }

      return {
        totalFines: firstPage.data.meta.total,
        totalFineAmount: Number(totalFineAmount.toFixed(2)),
        totalPaidAmount: Number(totalPaidAmount.toFixed(2)),
        totalOutstandingAmount: Number(
          totalOutstandingAmount.toFixed(2),
        ),
        unpaidFines,
        paidFines,
        waivedFines,
      };
    } catch (error) {
      throw this.toHttpError(
        error,
        'Unable to retrieve fine statistics from Circulation Service',
      );
    }
  }
}
