export class GetAppointmentByIdQuery {
  constructor(public readonly id: string) {}
}
export class ListAppointmentsQuery {
  public readonly page: number;
  public readonly limit: number;
  constructor(page: number = 1, limit: number = 10) {
    this.page = Math.max(1, page);
    this.limit = Math.min(Math.max(1, limit), 100);
  }
}
export class FindAppointmentsByPatientQuery {
  public readonly page: number;
  public readonly limit: number;
  constructor(public readonly patientIdNumber: string, page: number = 1, limit: number = 10) {
    this.page = Math.max(1, page);
    this.limit = Math.min(Math.max(1, limit), 100);
  }
}
export class FindAppointmentsByDateQuery {
  public readonly page: number;
  public readonly limit: number;
  constructor(public readonly date: Date, page: number = 1, limit: number = 10) {
    this.page = Math.max(1, page);
    this.limit = Math.min(Math.max(1, limit), 100);
  }
}
export class GetMedicalOrdersQuery {
  constructor(public readonly appointmentId: string) {}
}
export class FindMyAppointmentsQuery {
  public readonly page: number;
  public readonly limit: number;
  constructor(public readonly doctorEmail: string, page: number = 1, limit: number = 10) {
    this.page = Math.max(1, page);
    this.limit = Math.min(Math.max(1, limit), 100);
  }
}
