export enum AppointmentRequestStatus {
  PENDING = 'PENDING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

export interface AppointmentRequestProps {
  id: string;
  patientIdNumber: string;
  doctorIdNumber: string;
  appointmentDate: Date;
  status: AppointmentRequestStatus;
  appointmentId: string | null;
  failureReason: string | null;
  requestedBy: string;
  requestedByRole: string;
  createdAt: Date;
  processedAt: Date | null;
}

export class AppointmentRequest {
  private constructor(private readonly props: AppointmentRequestProps) {}

  static create(raw: {
    id: string;
    patientIdNumber: string;
    doctorIdNumber: string;
    appointmentDate: Date;
    requestedBy: string;
    requestedByRole: string;
  }): AppointmentRequest {
    return new AppointmentRequest({
      id: raw.id,
      patientIdNumber: raw.patientIdNumber,
      doctorIdNumber: raw.doctorIdNumber,
      appointmentDate: raw.appointmentDate,
      status: AppointmentRequestStatus.PENDING,
      appointmentId: null,
      failureReason: null,
      requestedBy: raw.requestedBy,
      requestedByRole: raw.requestedByRole,
      createdAt: new Date(),
      processedAt: null,
    });
  }

  static reconstitute(props: AppointmentRequestProps): AppointmentRequest {
    return new AppointmentRequest(props);
  }

  complete(appointmentId: string): AppointmentRequest {
    if (this.props.status !== AppointmentRequestStatus.PENDING) {
      throw new Error('Only PENDING requests can be completed');
    }
    return new AppointmentRequest({
      ...this.props,
      status: AppointmentRequestStatus.COMPLETED,
      appointmentId,
      processedAt: new Date(),
    });
  }

  fail(reason: string): AppointmentRequest {
    if (this.props.status !== AppointmentRequestStatus.PENDING) {
      throw new Error('Only PENDING requests can be failed');
    }
    return new AppointmentRequest({
      ...this.props,
      status: AppointmentRequestStatus.FAILED,
      failureReason: reason,
      processedAt: new Date(),
    });
  }

  get id(): string { return this.props.id; }
  get patientIdNumber(): string { return this.props.patientIdNumber; }
  get doctorIdNumber(): string { return this.props.doctorIdNumber; }
  get appointmentDate(): Date { return this.props.appointmentDate; }
  get status(): AppointmentRequestStatus { return this.props.status; }
  get appointmentId(): string | null { return this.props.appointmentId; }
  get failureReason(): string | null { return this.props.failureReason; }
  get requestedBy(): string { return this.props.requestedBy; }
  get requestedByRole(): string { return this.props.requestedByRole; }
  get createdAt(): Date { return this.props.createdAt; }
  get processedAt(): Date | null { return this.props.processedAt; }
  get isPending(): boolean { return this.props.status === AppointmentRequestStatus.PENDING; }
}
