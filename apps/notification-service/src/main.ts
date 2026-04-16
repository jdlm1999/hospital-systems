import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { NotificationModule } from './notification.module';

async function bootstrap() {
  const logger = new Logger('NotificationService');
  const app = await NestFactory.create(NotificationModule);

  await app.init();
  logger.log('Notification Service is running — consuming events from RabbitMQ');
}
bootstrap();
