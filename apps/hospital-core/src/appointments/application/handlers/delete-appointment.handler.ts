import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { DeleteAppointmentCommand } from '../commands/delete-appointment.command';
import { IAppointmentRepository, APPOINTMENT_REPOSITORY } from '../../domain/repositories/appointment.repository.interface';
import { NotFoundException } from '@app/shared/exceptions/not-found.exception';

@CommandHandler(DeleteAppointmentCommand)
export class DeleteAppointmentHandler implements ICommandHandler<DeleteAppointmentCommand> {
  constructor(@Inject(APPOINTMENT_REPOSITORY) private readonly apptRepo: IAppointmentRepository) {}

  async execute(command: DeleteAppointmentCommand): Promise<void> {
    const appt = await this.apptRepo.findById(command.id);
    if (!appt) throw new NotFoundException('Appointment', command.id);
    await this.apptRepo.delete(command.id);
  }
}
