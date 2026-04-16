import { IdNumber } from '../../../patients/domain/value-objects/id-number.value-object';
import { Email } from '../../../patients/domain/value-objects/email.value-object';

export interface DoctorProps {
  id: string;
  idNumber: IdNumber;
  firstName: string;
  lastName: string;
  email: Email;
  phone: string;
  address: string;
  city: string;
  licenseNumber: string;
  hireDate: Date;
  createdAt: Date;
  updatedAt: Date;
}

export class Doctor {
  private constructor(private readonly props: DoctorProps) {}

  static create(raw: {
    id: string;
    idNumber: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    licenseNumber: string;
    hireDate: Date;
  }): Doctor {
    return new Doctor({
      id: raw.id,
      idNumber: new IdNumber(raw.idNumber),
      firstName: raw.firstName.trim(),
      lastName: raw.lastName.trim(),
      email: new Email(raw.email),
      phone: raw.phone.trim(),
      address: raw.address.trim(),
      city: raw.city.trim(),
      licenseNumber: raw.licenseNumber.trim(),
      hireDate: raw.hireDate,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  static reconstitute(props: DoctorProps): Doctor {
    return new Doctor(props);
  }

  update(raw: Partial<{
    firstName: string; lastName: string; email: string;
    phone: string; address: string; city: string; licenseNumber: string;
  }>): Doctor {
    return new Doctor({
      ...this.props,
      ...(raw.firstName && { firstName: raw.firstName.trim() }),
      ...(raw.lastName && { lastName: raw.lastName.trim() }),
      ...(raw.email && { email: new Email(raw.email) }),
      ...(raw.phone && { phone: raw.phone.trim() }),
      ...(raw.address && { address: raw.address.trim() }),
      ...(raw.city && { city: raw.city.trim() }),
      ...(raw.licenseNumber && { licenseNumber: raw.licenseNumber.trim() }),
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
  get licenseNumber(): string { return this.props.licenseNumber; }
  get hireDate(): Date { return this.props.hireDate; }
  get createdAt(): Date { return this.props.createdAt; }
  get updatedAt(): Date { return this.props.updatedAt; }
  get fullName(): string { return `${this.props.firstName} ${this.props.lastName}`; }
}
