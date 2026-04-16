import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { UpdatePatientCommand } from '../commands/update-patient.command';
import { IPatientRepository, PATIENT_REPOSITORY } from '../../domain/repositories/patient.repository.interface';
import { Patient } from '../../domain/entities/patient.entity';
import { NotFoundException } from '@app/shared/exceptions/not-found.exception';

@CommandHandler(UpdatePatientCommand)
export class UpdatePatientHandler implements ICommandHandler<UpdatePatientCommand> {
  constructor(
    @Inject(PATIENT_REPOSITORY) private readonly repo: IPatientRepository,
  ) {}

  async execute(command: UpdatePatientCommand): Promise<Patient> {
    const patient = await this.repo.findById(command.id);
    if (!patient) throw new NotFoundException('Patient', command.id);

    const updated = patient.update({
      firstName: command.firstName,
      lastName: command.lastName,
      email: command.email,
      phone: command.phone,
      address: command.address,
      city: command.city,
    });

    return this.repo.update(updated);
  }
}
