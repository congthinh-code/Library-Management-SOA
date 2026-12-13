
import {
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

interface CirculationReturnsResponse {
  data: unknown[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

@Injectable()
export class CirculationClientService {
  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) { }

  private getCirculationUrl(): string {
    return (
      this.configService.get<string>('CIRCULATION_SERVICE_URL') ||
      'http://localhost:3004/api/v1'
    );
  }

  async getReturnsSummary(): Promise<{ totalReturns: number }> {
    try {
      const response = await firstValueFrom(
        this.httpService.get<CirculationReturnsResponse>(
          `${this.getCirculationUrl()}/returns`,
          {
            params: {
              page: 1,
              limit: 1,
            },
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
        this.httpService.get<CirculationReturnsResponse>(
          `${this.getCirculationUrl()}/loans`,
          {
            params: {
              page: 1,
              limit: 1,
            },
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
}
