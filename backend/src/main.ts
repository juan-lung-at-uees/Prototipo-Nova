import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { requestLoggingMiddleware } from './common/middleware/request-logging.middleware';
import { isSwaggerEnabled, resolveCorsOrigins } from './config/runtime-config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  const nodeEnv = config.get<string>('NODE_ENV');

  app.setGlobalPrefix('api');
  app.use(requestLoggingMiddleware);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const corsOrigins = resolveCorsOrigins(nodeEnv, config.get<string>('CORS_ORIGIN'));
  app.enableCors({
    origin: corsOrigins,
    credentials: false,
    exposedHeaders: ['X-Request-Id'],
  });

  if (isSwaggerEnabled(nodeEnv)) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Comercial Nova API')
      .setDescription(
        'API REST compartida por la web y una futura app móvil. Autenticación Bearer JWT.',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = Number(config.get<string>('PORT') ?? 3000);
  await app.listen(port);

  console.log(`API Comercial Nova escuchando en el puerto ${port}.`);
  if (isSwaggerEnabled(nodeEnv)) {
    console.log(`Documentación Swagger disponible en el puerto ${port}, ruta /api/docs.`);
  }
}

void bootstrap();
