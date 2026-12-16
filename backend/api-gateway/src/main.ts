import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { Logger, ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  const logger = new Logger('ApiGateway');
  app.setGlobalPrefix('api/v1');

  const origins = config.get<string>('CORS_ORIGINS', 'http://localhost:4200')
    .split(',').map((origin) => origin.trim()).filter(Boolean);
  app.enableCors({
    origin: origins,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'Idempotency-Key', 'X-Request-Id'],
    exposedHeaders: ['Content-Type', 'X-Request-Id'],
    credentials: true,
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));

  const port = Number(config.get<string>('PORT', '3000'));
  await app.listen(port);
  logger.log(`API Gateway running at http://localhost:${port}/api/v1`);
}
void bootstrap();
