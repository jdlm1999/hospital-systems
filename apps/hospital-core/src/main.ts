import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { HospitalCoreModule } from './hospital-core.module';
import { DomainExceptionFilter } from '@app/shared/filters/domain-exception.filter';
import { ResponseInterceptor } from '@app/shared/interceptors/response.interceptor';

async function bootstrap() {
  const app = await NestFactory.create(HospitalCoreModule);

  app.enableCors({
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'Accept'],
    credentials: false,
  });

  app.setGlobalPrefix('api/v1');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  app.useGlobalFilters(new DomainExceptionFilter());
  app.useGlobalInterceptors(new ResponseInterceptor());

  const config = new DocumentBuilder()
    .setTitle('Hospital Core API')
    .setDescription(
      `## Hospital Management Microservice
      
Manages patients, doctors, and medical appointments.

### Authentication
All endpoints require a Bearer JWT token obtained from the **Auth Service**.

### Roles & Permissions
| Role | Patients | Doctors | Appointments | Status Update | Medical Orders |
|------|----------|---------|--------------|---------------|----------------|
| ADMIN | Full CRUD | Full CRUD | Full CRUD | ✅ | ✅ |
| DOCTOR | Read | Read | Read | ✅ own only | ✅ own only |
| RECEPTIONIST | Create/Read/Update | Read | Create/Read | ❌ | ❌ |

### Concurrency
Appointment creation uses **pessimistic locking** to prevent double-booking.`,
    )
    .setVersion('1.0')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' })
    .addTag('Patients', 'Patient data management')
    .addTag('Doctors', 'Doctor data management')
    .addTag('Appointments', 'Medical appointment scheduling')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/v1/docs', app, document, {
    swaggerOptions: { persistAuthorization: true },
  });

  const port = process.env.CORE_PORT || 3000;
  await app.listen(port);
  console.log(`Hospital Core Service running on port ${port}`);
  console.log(`Swagger docs: http://localhost:${port}/api/v1/docs`);
}
bootstrap();
