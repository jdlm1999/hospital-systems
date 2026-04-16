export class RequestAppointmentCommand {
  constructor(
    public readonly patientIdNumber: string,
    public readonly doctorIdNumber: string,
    public readonly appointmentDate: Date,
    public readonly requestedBy: string,
    public readonly requestedByRole: string,
  ) {}
}
