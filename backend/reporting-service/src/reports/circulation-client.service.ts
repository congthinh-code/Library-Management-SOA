
import {
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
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

  private getAuthHeaders() {
    const token = this.configService.get<string>(
      'CIRCULATION_SERVICE_TOKEN',
    );

    if (!token) {
      throw new Error('CIRCULATION_SERVICE_TOKEN is not configured');
    }

    return {
      Authorization: `Bearer ${token}`,
    };
  }

  async getReturnsSummary(): Promise<{ totalReturns: number }> {
    try {
      const response = await firstValueFrom(
        this.httpService.get<PaginatedResponse<unknown>>(
          `${this.getCirculationUrl()}/returns`,
          {
            params: { page: 1, limit: 1 },
          },
        ),
      );

      return {
        totalReturns: response.data.meta.total,
      };
    } catch {
      throw new ServiceUnavailableException(
        'Unable to retrieve return statistics from Circulation Service',
      );
    }
  }

  async getLoansSummary(): Promise<{ totalLoans: number }> {
    try {
      const response = await firstValueFrom(
        this.httpService.get<PaginatedResponse<unknown>>(
          `${this.getCirculationUrl()}/loans`,
          {
            params: { page: 1, limit: 1 },
            headers: this.getAuthHeaders(),
          },
        ),
      );

      return {
        totalLoans: response.data.meta.total,
      };
    } catch {
      throw new ServiceUnavailableException(
        'Unable to retrieve loan statistics from Circulation Service',
      );
    }
  }

  async getOverdueSummary() {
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
            headers: this.getAuthHeaders(),
          },
        ),
      );

      return {
        totalOverdueLoans: response.data.meta.total,
      };
    } catch {
      throw new ServiceUnavailableException(
        'Unable to retrieve overdue statistics from Circulation Service',
      );
    }
  }

  async getViolationsSummary() {
    try {
      const firstPage = await firstValueFrom(
        this.httpService.get<PaginatedResponse<ViolationRecord>>(
          `${this.getCirculationUrl()}/violations`,
          {
            params: { page: 1, limit: 100 },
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
    } catch {
      throw new ServiceUnavailableException(
        'Unable to retrieve violation statistics from Circulation Service',
      );
    }
  }

  async getFinesSummary() {
    try {
      const firstPage = await firstValueFrom(
        this.httpService.get<PaginatedResponse<FineRecord>>(
          `${this.getCirculationUrl()}/fines`,
          {
            params: { page: 1, limit: 100 },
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
    } catch {
      throw new ServiceUnavailableException(
        'Unable to retrieve fine statistics from Circulation Service',
      );
    }
  }
}
