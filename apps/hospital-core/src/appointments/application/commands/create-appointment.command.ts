export class CreateAppointmentCommand {
  constructor(
    public readonly patientIdNumber: string,
    public readonly doctorIdNumber: string,
    public readonly appointmentDate: Date,
  ) {}
}
