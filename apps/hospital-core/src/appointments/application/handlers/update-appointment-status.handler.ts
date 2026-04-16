import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { UpdateAppointmentStatusCommand } from '../commands/update-appointment-status.command';
import { IAppointmentRepository, APPOINTMENT_REPOSITORY } from '../../domain/repositories/appointment.repository.interface';
import { Appointment } from '../../domain/entities/appointment.entity';
import { NotFoundException } from '@app/shared/exceptions/not-found.exception';
import { ForbiddenException } from '@app/shared/exceptions/forbidden.exception';
import { UserRole } from '@app/shared/decorators/roles.decorator';

@CommandHandler(UpdateAppointmentStatusCommand)
export class UpdateAppointmentStatusHandler implements ICommandHandler<UpdateAppointmentStatusCommand> {
  constructor(
    @Inject(APPOINTMENT_REPOSITORY) private readonly apptRepo: IAppointmentRepository,
  ) {}

  async execute(command: UpdateAppointmentStatusCommand): Promise<Appointment> {
    const appointment = await this.apptRepo.findById(command.appointmentId);
    if (!appointment) throw new NotFoundException('Appointment', command.appointmentId);

    if (
      command.requestingUserRole !== UserRole.ADMIN &&
      appointment.doctorId !== command.requestingDoctorId
    ) {
      throw new ForbiddenException('Only the assigned doctor can update the appointment status');
    }

    const updated = appointment.updateStatus(command.status);
    return this.apptRepo.save(updated);
  }
}
