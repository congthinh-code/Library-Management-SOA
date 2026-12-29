import {
  BadGatewayException,
  GatewayTimeoutException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { AxiosError, type AxiosRequestConfig } from 'axios';
import { firstValueFrom } from 'rxjs';

const ALLOWED_RESOURCES = new Set(['loans', 'returns', 'renewals', 'reservations', 'violations', 'fines', 'reader-portal']);
const HOP_BY_HOP_HEADERS = new Set([
  'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
  'te', 'trailers', 'transfer-encoding', 'upgrade', 'host', 'content-length', 'content-encoding',
]);

@Injectable()
export class CirculationProxyService {
  private readonly logger = new Logger(CirculationProxyService.name);
  private readonly baseUrl: string;
  private readonly apiPrefix: string;
  private readonly timeoutMs: number;

  constructor(private readonly http: HttpService, config: ConfigService) {
    this.baseUrl = config.get<string>('CIRCULATION_SERVICE_URL', 'http://localhost:3004').replace(/\/$/, '');
    this.apiPrefix = config.get<string>('CIRCULATION_SERVICE_API_PREFIX', '/api/v1');
    this.timeoutMs = Number(config.get<string>('CIRCULATION_SERVICE_TIMEOUT_MS', '10000'));
  }

  async forward(req: Request, res: Response): Promise<void> {
    const originalUrl = req.originalUrl || req.url;
    const suffix = originalUrl.replace(/^\/api\/v1\/circulation(?=\/|\?|$)/, '');
    const resource = suffix.split('?')[0].split('/').filter(Boolean)[0];
    if (!resource || !ALLOWED_RESOURCES.has(resource)) {
      res.status(404).json({ statusCode: 404, message: 'Circulation endpoint not found' });
      return;
    }

    const prefix = this.apiPrefix.startsWith('/') ? this.apiPrefix : `/${this.apiPrefix}`;
    const headers: Record<string, string> = {};
    for (const name of ['authorization', 'content-type', 'accept', 'idempotency-key', 'x-request-id']) {
      const value = req.headers[name];
      if (typeof value === 'string') headers[name] = value;
    }
    const config: AxiosRequestConfig = {
      url: `${this.baseUrl}${prefix}${suffix}`,
      method: req.method,
      headers,
      data: ['GET', 'HEAD'].includes(req.method.toUpperCase()) ? undefined : req.body,
      timeout: this.timeoutMs,
      maxRedirects: 0,
      validateStatus: () => true,
      responseType: 'arraybuffer',
    };

    try {
      const upstream = await firstValueFrom(this.http.request(config));
      for (const [name, value] of Object.entries(upstream.headers ?? {})) {
        if (!HOP_BY_HOP_HEADERS.has(name.toLowerCase()) && value !== undefined) {
          res.setHeader(name, value as string | number | readonly string[]);
        }
      }
      res.status(upstream.status).send(upstream.data);
    } catch (error) {
      if (error instanceof AxiosError && (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT')) {
        throw new GatewayTimeoutException('Circulation Service request timed out');
      }
      this.logger.error(`Unable to reach Circulation Service: ${error instanceof Error ? error.message : String(error)}`);
      if (error instanceof AxiosError && error.response) {
        throw new BadGatewayException('Invalid response from Circulation Service');
      }
      throw new ServiceUnavailableException('Circulation Service is unavailable');
    }
  }
}
