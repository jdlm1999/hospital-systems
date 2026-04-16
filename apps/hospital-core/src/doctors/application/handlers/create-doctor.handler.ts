import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { CreateDoctorCommand } from '../commands/create-doctor.command';
import { IDoctorRepository, DOCTOR_REPOSITORY } from '../../domain/repositories/doctor.repository.interface';
import { Doctor } from '../../domain/entities/doctor.entity';
import { ConflictException } from '@app/shared/exceptions/conflict.exception';

@CommandHandler(CreateDoctorCommand)
export class CreateDoctorHandler implements ICommandHandler<CreateDoctorCommand> {
  constructor(@Inject(DOCTOR_REPOSITORY) private readonly repo: IDoctorRepository) {}

  async execute(command: CreateDoctorCommand): Promise<Doctor> {
    if (await this.repo.existsByIdNumber(command.idNumber)) {
      return this.repo.findByIdNumber(command.idNumber);
    }
    if (await this.repo.existsByEmail(command.email)) {
      throw new ConflictException(`Email '${command.email}' is already registered`);
    }
    if (await this.repo.existsByLicense(command.licenseNumber)) {
      throw new ConflictException(`License number '${command.licenseNumber}' is already registered`);
    }
    return this.repo.save(Doctor.create({ id: uuidv4(), ...command }));
  }
}
