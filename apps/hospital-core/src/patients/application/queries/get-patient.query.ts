export class GetPatientByIdQuery {
  constructor(public readonly id: string) {}
}

export class GetPatientByIdNumberQuery {
  constructor(public readonly idNumber: string) {}
}

export class ListPatientsQuery {
  public readonly page: number;
  public readonly limit: number;
  constructor(page: number = 1, limit: number = 10) {
    this.page = Math.max(1, page);
    this.limit = Math.min(Math.max(1, limit), 100);
  }
}
