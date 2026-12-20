
import {
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

interface ReaderListResponse {
  meta: {
    total: number;
  };
}

@Injectable()
export class ReaderClientService {
  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {}

  async getReadersSummary(): Promise<{ totalReaders: number }> {
    const readerUrl =
      this.configService.get<string>('READER_SERVICE_URL') ||
      'http://localhost:3003/api/v1';

    const token = this.configService.get<string>(
      'READER_SERVICE_TOKEN',
    );

    if (!token) {
      throw new ServiceUnavailableException(
        'Reader service access token is not configured',
      );
    }

    try {
      const response = await firstValueFrom(
        this.httpService.get<ReaderListResponse>(
          `${readerUrl}/readers?page=1&limit=1`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        ),
      );

      return {
        totalReaders: response.data.meta.total,
      };
    } catch {
      throw new ServiceUnavailableException(
        'Unable to retrieve reader statistics from Reader Service',
      );
    }
  }
}
