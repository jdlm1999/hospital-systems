import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './infrastructure/http/auth.controller';
import { HealthController } from './infrastructure/http/health.controller';
import { RegisterUserHandler } from './application/handlers/register-user.handler';
import { LoginUserHandler } from './application/handlers/login-user.handler';
import { UserRepository } from './infrastructure/persistence/user.repository';
import { UserOrmEntity } from './infrastructure/persistence/user.orm-entity';
import { JwtStrategy } from './infrastructure/http/guards/jwt.strategy';
import { USER_REPOSITORY } from './domain/repositories/user.repository.interface';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60000,   // 1 minute window
        limit: 60,    // 60 requests/min per IP (endpoints can override with @Throttle)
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
        database: config.get('DB_NAME', 'hospital_auth'),
        entities: [UserOrmEntity],
        synchronize: config.get('DB_SYNCHRONIZE', 'false') === 'true',
        logging: config.get('NODE_ENV') === 'development',
      }),
      inject: [ConfigService],
    }),
    TypeOrmModule.forFeature([UserOrmEntity]),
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
  controllers: [AuthController, HealthController],
  providers: [
    RegisterUserHandler,
    LoginUserHandler,
    JwtStrategy,
    { provide: USER_REPOSITORY, useClass: UserRepository },
    // Apply ThrottlerGuard globally within this service
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AuthServiceModule {}

