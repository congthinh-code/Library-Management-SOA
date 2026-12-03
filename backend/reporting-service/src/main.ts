import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const port = Number(process.env.PORT) || 3005;

  await app.listen(port);

  console.log(`Reporting Service is running on port ${port}`);
}

void bootstrap();
