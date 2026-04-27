import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { PassportModule } from '@nestjs/passport';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';

import { PatientOrmEntity } from './patients/infrastructure/persistence/patient.orm-entity';
import { DoctorOrmEntity } from './doctors/infrastructure/persistence/doctor.orm-entity';
import { AppointmentOrmEntity } from './appointments/infrastructure/persistence/appointment.orm-entity';
import { MedicalOrderOrmEntity } from './appointments/infrastructure/persistence/medical-order.orm-entity';
import { AppointmentRequestOrmEntity } from './appointments/infrastructure/persistence/appointment-request.orm-entity';

import { PatientRepository } from './patients/infrastructure/persistence/patient.repository';
import { DoctorRepository } from './doctors/infrastructure/persistence/doctor.repository';
import { AppointmentRepository } from './appointments/infrastructure/persistence/appointment.repository';
import { AppointmentRequestRepository } from './appointments/infrastructure/persistence/appointment-request.repository';

import { PATIENT_REPOSITORY } from './patients/domain/repositories/patient.repository.interface';
import { DOCTOR_REPOSITORY } from './doctors/domain/repositories/doctor.repository.interface';
import { APPOINTMENT_REPOSITORY } from './appointments/domain/repositories/appointment.repository.interface';
import { APPOINTMENT_REQUEST_REPOSITORY } from './appointments/domain/repositories/appointment-request.repository.interface';

import { CreatePatientHandler } from './patients/application/handlers/create-patient.handler';
import { UpdatePatientHandler } from './patients/application/handlers/update-patient.handler';
import { DeletePatientHandler } from './patients/application/handlers/delete-patient.handler';
import { GetPatientByIdHandler, GetPatientByIdNumberHandler, ListPatientsHandler } from './patients/application/handlers/get-patient.handler';

import { CreateDoctorHandler } from './doctors/application/handlers/create-doctor.handler';
import { UpdateDoctorHandler } from './doctors/application/handlers/update-doctor.handler';
import { DeleteDoctorHandler } from './doctors/application/handlers/delete-doctor.handler';
import { GetDoctorByIdHandler, GetDoctorByIdNumberHandler, ListDoctorsHandler, GetAvailableDoctorsHandler } from './doctors/application/handlers/get-doctor.handler';

import { CreateAppointmentHandler } from './appointments/application/handlers/create-appointment.handler';
import { UpdateAppointmentStatusHandler } from './appointments/application/handlers/update-appointment-status.handler';
import { AddMedicalOrderHandler } from './appointments/application/handlers/add-medical-order.handler';
import { DeleteAppointmentHandler } from './appointments/application/handlers/delete-appointment.handler';
import { GetAppointmentByIdHandler, ListAppointmentsHandler, FindAppointmentsByPatientHandler, FindAppointmentsByDateHandler, GetMedicalOrdersHandler, FindMyAppointmentsHandler } from './appointments/application/handlers/get-appointment.handler';
import { RequestAppointmentHandler } from './appointments/application/handlers/request-appointment.handler';
import { GetAppointmentRequestHandler } from './appointments/application/handlers/get-appointment-request.handler';
import { ProcessAppointmentRequestHandler } from './appointments/application/handlers/process-appointment-request.handler';

import { AppointmentRequestConsumer } from './appointments/infrastructure/queue/appointment-request-consumer.service';
import { SqsAppointmentConsumer } from './appointments/infrastructure/queue/sqs-appointment-consumer.service';

import { PatientsController } from './patients/infrastructure/http/patients.controller';
import { DoctorsController } from './doctors/infrastructure/http/doctors.controller';
import { AppointmentsController } from './appointments/infrastructure/http/appointments.controller';
import { HealthController } from './shared/http/health.controller';
import { JwtStrategy } from './shared/guards/jwt.strategy';

import { RabbitMqEventBus } from '@app/shared/event-bus/rabbitmq-event-bus.service';
import { SnsEventBus } from '@app/shared/event-bus/sns-event-bus.service';
import { RabbitMqAppointmentQueue } from '@app/shared/event-bus/rabbitmq-appointment-queue.service';
import { SqsAppointmentQueue } from '@app/shared/event-bus/sqs-appointment-queue.service';
import { EVENT_BUS } from '@app/shared/interfaces/event-bus.interface';
import { APPOINTMENT_REQUEST_QUEUE } from '@app/shared/interfaces/appointment-request-queue.interface';
import { RedisCacheService } from '@app/shared/cache/redis-cache.service';
import { CACHE_SERVICE } from './shared/tokens/cache.tokens';

const PatientHandlers = [CreatePatientHandler, UpdatePatientHandler, DeletePatientHandler, GetPatientByIdHandler, GetPatientByIdNumberHandler, ListPatientsHandler];
const DoctorHandlers = [CreateDoctorHandler, UpdateDoctorHandler, DeleteDoctorHandler, GetDoctorByIdHandler, GetDoctorByIdNumberHandler, ListDoctorsHandler, GetAvailableDoctorsHandler];
const AppointmentHandlers = [
  CreateAppointmentHandler,
  UpdateAppointmentStatusHandler,
  AddMedicalOrderHandler,
  DeleteAppointmentHandler,
  GetAppointmentByIdHandler,
  ListAppointmentsHandler,
  FindAppointmentsByPatientHandler,
  FindAppointmentsByDateHandler,
  GetMedicalOrdersHandler,
  FindMyAppointmentsHandler,
  RequestAppointmentHandler,
  GetAppointmentRequestHandler,
];

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60000,   // 1 minute window
        limit: 100,   // 100 req/min per IP (write endpoints can override with @Throttle)
      },
    ]),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get('DB_HOST', 'localhost'),
        port: config.get<number>('DB_PORT', 5432),
        username: config.get('DB_USER', 'postgres'),
        password: config.get('DB_PASS', 'postgres'),
        database: config.get('DB_NAME', 'hospital_core'),
        entities: [PatientOrmEntity, DoctorOrmEntity, AppointmentOrmEntity, MedicalOrderOrmEntity, AppointmentRequestOrmEntity],
        synchronize: config.get('DB_SYNCHRONIZE', 'false') === 'true',
        logging: config.get('NODE_ENV') === 'development',
      }),
      inject: [ConfigService],
    }),
    TypeOrmModule.forFeature([PatientOrmEntity, DoctorOrmEntity, AppointmentOrmEntity, MedicalOrderOrmEntity, AppointmentRequestOrmEntity]),
    CqrsModule,
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => ({
        secret: config.get('JWT_SECRET', 'hospital-secret-key'),
        signOptions: { expiresIn: config.get('JWT_EXPIRES_IN', '24h') },
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [PatientsController, DoctorsController, AppointmentsController, HealthController],
  providers: [
    ...PatientHandlers, ...DoctorHandlers, ...AppointmentHandlers,
    JwtStrategy,
    ProcessAppointmentRequestHandler,
    { provide: PATIENT_REPOSITORY, useClass: PatientRepository },
    { provide: DOCTOR_REPOSITORY, useClass: DoctorRepository },
    { provide: APPOINTMENT_REPOSITORY, useClass: AppointmentRepository },
    { provide: APPOINTMENT_REQUEST_REPOSITORY, useClass: AppointmentRequestRepository },
    // Apply ThrottlerGuard globally within this service
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    // Event Bus — selectable via EVENT_BUS_PROVIDER env var:
    //   'sns'      → SnsEventBus (AWS production, requires SNS_TOPIC_ARN)
    //   'rabbitmq' → RabbitMqEventBus (default, local dev via docker-compose)
    {
      provide: EVENT_BUS,
      useFactory: (config: ConfigService) => {
        const provider = config.get<string>('EVENT_BUS_PROVIDER', 'rabbitmq');
        if (provider === 'sns') {
          const topicArn = config.get<string>('SNS_TOPIC_ARN', '');
          return new SnsEventBus(topicArn);
        }
        return new RabbitMqEventBus(config.get('RABBITMQ_URL', 'amqp://guest:guest@localhost:5672'));
      },
      inject: [ConfigService],
    },
    // Appointment Request Queue — selectable via APPOINTMENT_QUEUE_PROVIDER env var:
    //   'sqs'      → SqsAppointmentQueue (AWS production, requires APPOINTMENT_QUEUE_URL)
    //   'rabbitmq' → RabbitMqAppointmentQueue (default, local dev via docker-compose)
    {
      provide: APPOINTMENT_REQUEST_QUEUE,
      useFactory: (config: ConfigService) => {
        const provider = config.get<string>('APPOINTMENT_QUEUE_PROVIDER', 'rabbitmq');
        if (provider === 'sqs') {
          const queueUrl = config.get<string>('APPOINTMENT_QUEUE_URL', '');
          return new SqsAppointmentQueue(queueUrl);
        }
        return new RabbitMqAppointmentQueue(config.get('RABBITMQ_URL', 'amqp://guest:guest@localhost:5672'));
      },
      inject: [ConfigService],
    },
    // Redis Cache Service — @Optional() in handlers so service still works if Redis is down
    {
      provide: CACHE_SERVICE,
      useFactory: (config: ConfigService) =>
        new RedisCacheService(config.get('REDIS_URL', 'redis://localhost:6379')),
      inject: [ConfigService],
    },
    // Queue consumer — runs in the same process as hospital-core, listens for appointment requests
    // Selects SqsAppointmentConsumer (AWS/SQS) or AppointmentRequestConsumer (local/RabbitMQ)
    {
      provide: 'APPOINTMENT_CONSUMER',
      useFactory: (config: ConfigService, handler: ProcessAppointmentRequestHandler) => {
        const provider = config.get<string>('APPOINTMENT_QUEUE_PROVIDER', 'rabbitmq');
        if (provider === 'sqs') {
          const queueUrl = config.get<string>('APPOINTMENT_QUEUE_URL', '');
          return new SqsAppointmentConsumer(queueUrl, handler);
        }
        // Default: RabbitMQ for local development
        return new AppointmentRequestConsumer(
          config.get('RABBITMQ_URL', 'amqp://guest:guest@localhost:5672'),
          handler,
        );
      },
      inject: [ConfigService, ProcessAppointmentRequestHandler],
    },
  ],
})
export class HospitalCoreModule {}
