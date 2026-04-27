import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject, Optional } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { CreateDoctorCommand } from '../commands/create-doctor.command';
import { IDoctorRepository, DOCTOR_REPOSITORY } from '../../domain/repositories/doctor.repository.interface';
import { Doctor } from '../../domain/entities/doctor.entity';
import { ConflictException } from '@app/shared/exceptions/conflict.exception';
import { RedisCacheService } from '@app/shared/cache/redis-cache.service';
import { CACHE_SERVICE } from '../../../shared/tokens/cache.tokens';

@CommandHandler(CreateDoctorCommand)
export class CreateDoctorHandler implements ICommandHandler<CreateDoctorCommand> {
  constructor(
    @Inject(DOCTOR_REPOSITORY) private readonly repo: IDoctorRepository,
    @Optional() @Inject(CACHE_SERVICE) private readonly cache?: RedisCacheService,
  ) {}

  async execute(command: CreateDoctorCommand): Promise<Doctor> {
    if (await this.repo.existsByIdNumber(command.idNumber)) {
      const existing = await this.repo.findByIdNumber(command.idNumber);
      if (existing.email.toString() !== command.email.toLowerCase().trim()) {
        throw new ConflictException(`ID number '${command.idNumber}' is already registered with a different email`);
      }
      return existing;
    }
    if (await this.repo.existsByEmail(command.email)) {
      throw new ConflictException(`Email '${command.email}' is already registered`);
    }
    if (await this.repo.existsByLicense(command.licenseNumber)) {
      throw new ConflictException(`License number '${command.licenseNumber}' is already registered`);
    }
    const doctor = await this.repo.save(Doctor.create({ id: uuidv4(), ...command }));
    if (this.cache) this.cache.delByPattern('doctors:*').catch(() => {});
    return doctor;
  }
}
