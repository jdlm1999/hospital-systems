import { AppointmentStatus } from '../../domain/entities/appointment.entity';

export class UpdateAppointmentStatusCommand {
  constructor(
    public readonly appointmentId: string,
    public readonly status: AppointmentStatus,
    public readonly requestingDoctorId: string,
    public readonly requestingUserRole: string,
  ) {}
}
