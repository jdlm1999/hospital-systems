export class CreatePatientCommand {
  constructor(
    public readonly idNumber: string,
    public readonly firstName: string,
    public readonly lastName: string,
    public readonly email: string,
    public readonly phone: string,
    public readonly address: string,
    public readonly city: string,
  ) {}
}
