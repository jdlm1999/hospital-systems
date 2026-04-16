import { ValidationException } from '@app/shared/exceptions/validation.exception';

export enum AppointmentStatus {
  PROGRAMADA = 'PROGRAMADA',
  ASISTIO = 'ASISTIO',
  NO_ASISTIO = 'NO_ASISTIO',
}

export interface AppointmentProps {
  id: string;
  patientId: string;
  doctorId: string;
  appointmentDate: Date;
  status: AppointmentStatus;
  statusUpdatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export class Appointment {
  private constructor(private readonly props: AppointmentProps) {}

  static create(raw: {
    id: string;
    patientId: string;
    doctorId: string;
    appointmentDate: Date;
  }): Appointment {
    return new Appointment({
      id: raw.id,
      patientId: raw.patientId,
      doctorId: raw.doctorId,
      appointmentDate: raw.appointmentDate,
      status: AppointmentStatus.PROGRAMADA,
      statusUpdatedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  static reconstitute(props: AppointmentProps): Appointment {
    return new Appointment(props);
  }

  updateStatus(status: AppointmentStatus): Appointment {
    if (this.props.status !== AppointmentStatus.PROGRAMADA) {
      throw new ValidationException('Only PROGRAMADA appointments can be updated');
    }
    return new Appointment({
      ...this.props,
      status,
      statusUpdatedAt: new Date(),
      updatedAt: new Date(),
    });
  }

  get id(): string { return this.props.id; }
  get patientId(): string { return this.props.patientId; }
  get doctorId(): string { return this.props.doctorId; }
  get appointmentDate(): Date { return this.props.appointmentDate; }
  get status(): AppointmentStatus { return this.props.status; }
  get statusUpdatedAt(): Date | null { return this.props.statusUpdatedAt; }
  get createdAt(): Date { return this.props.createdAt; }
  get updatedAt(): Date { return this.props.updatedAt; }
  get isProgramada(): boolean { return this.props.status === AppointmentStatus.PROGRAMADA; }
}
