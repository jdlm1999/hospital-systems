import { IdNumber } from '../value-objects/id-number.value-object';
import { Email } from '../value-objects/email.value-object';

export interface PatientProps {
  id: string;
  idNumber: IdNumber;
  firstName: string;
  lastName: string;
  email: Email;
  phone: string;
  address: string;
  city: string;
  createdAt: Date;
  updatedAt: Date;
}

export class Patient {
  private constructor(private readonly props: PatientProps) {}

  static create(raw: {
    id: string;
    idNumber: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    address: string;
    city: string;
  }): Patient {
    return new Patient({
      id: raw.id,
      idNumber: new IdNumber(raw.idNumber),
      firstName: raw.firstName.trim(),
      lastName: raw.lastName.trim(),
      email: new Email(raw.email),
      phone: raw.phone.trim(),
      address: raw.address.trim(),
      city: raw.city.trim(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  static reconstitute(props: PatientProps): Patient {
    return new Patient(props);
  }

  update(raw: Partial<{
    firstName: string; lastName: string; email: string;
    phone: string; address: string; city: string;
  }>): Patient {
    return new Patient({
      ...this.props,
      ...(raw.firstName && { firstName: raw.firstName.trim() }),
      ...(raw.lastName && { lastName: raw.lastName.trim() }),
      ...(raw.email && { email: new Email(raw.email) }),
      ...(raw.phone && { phone: raw.phone.trim() }),
      ...(raw.address && { address: raw.address.trim() }),
      ...(raw.city && { city: raw.city.trim() }),
      updatedAt: new Date(),
    });
  }

  get id(): string { return this.props.id; }
  get idNumber(): IdNumber { return this.props.idNumber; }
  get firstName(): string { return this.props.firstName; }
  get lastName(): string { return this.props.lastName; }
  get email(): Email { return this.props.email; }
  get phone(): string { return this.props.phone; }
  get address(): string { return this.props.address; }
  get city(): string { return this.props.city; }
  get createdAt(): Date { return this.props.createdAt; }
  get updatedAt(): Date { return this.props.updatedAt; }
  get fullName(): string { return `${this.props.firstName} ${this.props.lastName}`; }
}
