import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { allowPhotoBody } from './common/photo-body';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const corsOrigins = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: corsOrigins.length > 0 ? corsOrigins : false,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
  });

  app.setGlobalPrefix('api', {});

  allowPhotoBody(app, '/api/predictions');

  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    // Sin conversión implícita: con ella, el string "false" se convertía en true
    // y un tipo equivocado se guardaba mal en vez de responder 400.
    transform: true,
  }));
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
