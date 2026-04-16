import { ValidationException } from '@app/shared/exceptions/validation.exception';

export class IdNumber {
  private readonly value: string;

  constructor(value: string) {
    if (!value || !/^\d+$/.test(value)) {
      throw new ValidationException('ID number must contain only digits');
    }
    if (value.length > 20) {
      throw new ValidationException('ID number must not exceed 20 characters');
    }
    this.value = value;
  }

  toString(): string { return this.value; }
  equals(other: IdNumber): boolean { return this.value === other.value; }
}
