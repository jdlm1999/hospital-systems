export class AddMedicalOrderCommand {
  constructor(
    public readonly appointmentId: string,
    public readonly description: string,
    public readonly expiryDate: Date,
    public readonly specialty: string,
    public readonly requestingDoctorId: string,
    public readonly requestingUserRole: string,
  ) {}
}
