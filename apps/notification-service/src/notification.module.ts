import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AppointmentCreatedConsumer } from './consumers/appointment-created.consumer';
import { PatientRegisteredConsumer } from './consumers/patient-registered.consumer';
import { AppointmentRequestProcessedConsumer } from './consumers/appointment-request-processed.consumer';
import { RabbitMqConsumerService } from './rabbitmq/rabbitmq-consumer.service';
import { NotificationLogger } from './services/notification-logger.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),
  ],
  providers: [
    NotificationLogger,
    AppointmentCreatedConsumer,
    PatientRegisteredConsumer,
    AppointmentRequestProcessedConsumer,
    {
      provide: RabbitMqConsumerService,
      useFactory: (
        config: ConfigService,
        apptConsumer: AppointmentCreatedConsumer,
        patientConsumer: PatientRegisteredConsumer,
        requestProcessedConsumer: AppointmentRequestProcessedConsumer,
      ) =>
        new RabbitMqConsumerService(
          config.get('RABBITMQ_URL', 'amqp://guest:guest@localhost:5672'),
          [apptConsumer, patientConsumer, requestProcessedConsumer],
        ),
      inject: [ConfigService, AppointmentCreatedConsumer, PatientRegisteredConsumer, AppointmentRequestProcessedConsumer],
    },
  ],
})
export class NotificationModule {}
