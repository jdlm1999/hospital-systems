import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { DeletePatientCommand } from '../commands/delete-patient.command';
import { IPatientRepository, PATIENT_REPOSITORY } from '../../domain/repositories/patient.repository.interface';
import { NotFoundException } from '@app/shared/exceptions/not-found.exception';

@CommandHandler(DeletePatientCommand)
export class DeletePatientHandler implements ICommandHandler<DeletePatientCommand> {
  constructor(
    @Inject(PATIENT_REPOSITORY) private readonly repo: IPatientRepository,
  ) {}

  async execute(command: DeletePatientCommand): Promise<void> {
    const exists = await this.repo.findById(command.id);
    if (!exists) throw new NotFoundException('Patient', command.id);
    await this.repo.delete(command.id);
  }
}
