import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject, Optional } from '@nestjs/common';
import { DeleteDoctorCommand } from '../commands/delete-doctor.command';
import { IDoctorRepository, DOCTOR_REPOSITORY } from '../../domain/repositories/doctor.repository.interface';
import { NotFoundException } from '@app/shared/exceptions/not-found.exception';
import { RedisCacheService } from '@app/shared/cache/redis-cache.service';
import { CACHE_SERVICE } from '../../../shared/tokens/cache.tokens';

@CommandHandler(DeleteDoctorCommand)
export class DeleteDoctorHandler implements ICommandHandler<DeleteDoctorCommand> {
  constructor(
    @Inject(DOCTOR_REPOSITORY) private readonly repo: IDoctorRepository,
    @Optional() @Inject(CACHE_SERVICE) private readonly cache?: RedisCacheService,
  ) {}

  async execute(command: DeleteDoctorCommand): Promise<void> {
    const doctor = await this.repo.findById(command.id);
    if (!doctor) throw new NotFoundException('Doctor', command.id);
    await this.repo.delete(command.id);
    if (this.cache) this.cache.delByPattern('doctors:*').catch(() => {});
  }
}
