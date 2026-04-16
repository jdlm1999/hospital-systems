import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { AddMedicalOrderCommand } from '../commands/add-medical-order.command';
import { IAppointmentRepository, APPOINTMENT_REPOSITORY } from '../../domain/repositories/appointment.repository.interface';
import { MedicalOrder } from '../../domain/entities/medical-order.entity';
import { NotFoundException } from '@app/shared/exceptions/not-found.exception';
import { ForbiddenException } from '@app/shared/exceptions/forbidden.exception';
import { UserRole } from '@app/shared/decorators/roles.decorator';

@CommandHandler(AddMedicalOrderCommand)
export class AddMedicalOrderHandler implements ICommandHandler<AddMedicalOrderCommand> {
  constructor(
    @Inject(APPOINTMENT_REPOSITORY) private readonly apptRepo: IAppointmentRepository,
  ) {}

  async execute(command: AddMedicalOrderCommand): Promise<MedicalOrder> {
    const appointment = await this.apptRepo.findById(command.appointmentId);
    if (!appointment) throw new NotFoundException('Appointment', command.appointmentId);

    if (
      command.requestingUserRole !== UserRole.ADMIN &&
      appointment.doctorId !== command.requestingDoctorId
    ) {
      throw new ForbiddenException('Only the assigned doctor can add medical orders');
    }

    const order = MedicalOrder.create({
      id: uuidv4(),
      appointmentId: command.appointmentId,
      description: command.description,
      expiryDate: command.expiryDate,
      specialty: command.specialty,
    });

    return this.apptRepo.addMedicalOrder(order);
  }
}
