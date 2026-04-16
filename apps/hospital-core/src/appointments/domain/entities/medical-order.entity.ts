export interface MedicalOrderProps {
  id: string;
  appointmentId: string;
  description: string;
  expiryDate: Date;
  specialty: string;
  createdAt: Date;
}

export class MedicalOrder {
  private constructor(private readonly props: MedicalOrderProps) {}

  static create(raw: {
    id: string;
    appointmentId: string;
    description: string;
    expiryDate: Date;
    specialty: string;
  }): MedicalOrder {
    return new MedicalOrder({ ...raw, createdAt: new Date() });
  }

  static reconstitute(props: MedicalOrderProps): MedicalOrder {
    return new MedicalOrder(props);
  }

  get id(): string { return this.props.id; }
  get appointmentId(): string { return this.props.appointmentId; }
  get description(): string { return this.props.description; }
  get expiryDate(): Date { return this.props.expiryDate; }
  get specialty(): string { return this.props.specialty; }
  get createdAt(): Date { return this.props.createdAt; }
}
