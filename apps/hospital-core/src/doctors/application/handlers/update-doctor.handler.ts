import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject, Optional } from '@nestjs/common';
import { UpdateDoctorCommand } from '../commands/update-doctor.command';
import { IDoctorRepository, DOCTOR_REPOSITORY } from '../../domain/repositories/doctor.repository.interface';
import { Doctor } from '../../domain/entities/doctor.entity';
import { NotFoundException } from '@app/shared/exceptions/not-found.exception';
import { RedisCacheService } from '@app/shared/cache/redis-cache.service';
import { CACHE_SERVICE } from '../../../shared/tokens/cache.tokens';

@CommandHandler(UpdateDoctorCommand)
export class UpdateDoctorHandler implements ICommandHandler<UpdateDoctorCommand> {
  constructor(
    @Inject(DOCTOR_REPOSITORY) private readonly repo: IDoctorRepository,
    @Optional() @Inject(CACHE_SERVICE) private readonly cache?: RedisCacheService,
  ) {}

  async execute(command: UpdateDoctorCommand): Promise<Doctor> {
    const doctor = await this.repo.findById(command.id);
    if (!doctor) throw new NotFoundException('Doctor', command.id);
    const updated = await this.repo.update(doctor.update(command));
    if (this.cache) this.cache.delByPattern('doctors:*').catch(() => {});
    return updated;
  }
}
