import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject, Logger, Optional } from '@nestjs/common';
import { GetDoctorByIdQuery, GetDoctorByIdNumberQuery, ListDoctorsQuery, GetAvailableDoctorsQuery } from '../queries/get-doctor.query';
import { IDoctorRepository, DOCTOR_REPOSITORY } from '../../domain/repositories/doctor.repository.interface';
import { Doctor } from '../../domain/entities/doctor.entity';
import { PaginatedResult } from '@app/shared/interfaces/pagination.interface';
import { NotFoundException } from '@app/shared/exceptions/not-found.exception';
import { RedisCacheService } from '@app/shared/cache/redis-cache.service';
import { CACHE_SERVICE } from '../../../shared/tokens/cache.tokens';

@QueryHandler(GetDoctorByIdQuery)
export class GetDoctorByIdHandler implements IQueryHandler<GetDoctorByIdQuery> {
  constructor(@Inject(DOCTOR_REPOSITORY) private readonly repo: IDoctorRepository) {}
  async execute(q: GetDoctorByIdQuery): Promise<Doctor> {
    const d = await this.repo.findById(q.id);
    if (!d) throw new NotFoundException('Doctor', q.id);
    return d;
  }
}

@QueryHandler(GetDoctorByIdNumberQuery)
export class GetDoctorByIdNumberHandler implements IQueryHandler<GetDoctorByIdNumberQuery> {
  constructor(@Inject(DOCTOR_REPOSITORY) private readonly repo: IDoctorRepository) {}
  async execute(q: GetDoctorByIdNumberQuery): Promise<Doctor> {
    const d = await this.repo.findByIdNumber(q.idNumber);
    if (!d) throw new NotFoundException('Doctor', q.idNumber);
    return d;
  }
}

@QueryHandler(ListDoctorsQuery)
export class ListDoctorsHandler implements IQueryHandler<ListDoctorsQuery> {
  private readonly logger = new Logger(ListDoctorsHandler.name);

  constructor(
    @Inject(DOCTOR_REPOSITORY) private readonly repo: IDoctorRepository,
    @Optional() @Inject(CACHE_SERVICE) private readonly cache?: RedisCacheService,
  ) {}

  async execute(q: ListDoctorsQuery): Promise<PaginatedResult<Doctor>> {
    const key = `doctors:list:${q.page}:${q.limit}`;
    try {
      if (this.cache) {
        const cached = await this.cache.get<PaginatedResult<Doctor>>(key);
        if (cached) return cached;
      }
    } catch (err) {
      this.logger.warn('Cache read failed, falling back to DB', err?.message);
    }

    const result = await this.repo.findAll({ page: q.page, limit: q.limit });

    if (this.cache) {
      this.cache.set(key, result, 120).catch(() => {});
    }
    return result;
  }
}

@QueryHandler(GetAvailableDoctorsQuery)
export class GetAvailableDoctorsHandler implements IQueryHandler<GetAvailableDoctorsQuery> {
  private readonly logger = new Logger(GetAvailableDoctorsHandler.name);

  constructor(
    @Inject(DOCTOR_REPOSITORY) private readonly repo: IDoctorRepository,
    @Optional() @Inject(CACHE_SERVICE) private readonly cache?: RedisCacheService,
  ) {}

  async execute(q: GetAvailableDoctorsQuery): Promise<Doctor[]> {
    const dateStr = q.date.toISOString().split('T')[0];
    const key = `doctors:available:${dateStr}`;

    try {
      if (this.cache) {
        const cached = await this.cache.get<Doctor[]>(key);
        if (cached) return cached;
      }
    } catch (err) {
      this.logger.warn('Cache read failed, falling back to DB', err?.message);
    }

    const result = await this.repo.findAvailableByDate(q.date);

    if (this.cache) {
      this.cache.set(key, result, 60).catch(() => {});
    }
    return result;
  }
}
