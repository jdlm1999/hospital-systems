import { ValidationException } from '@app/shared/exceptions/validation.exception';

export class Email {
  private readonly value: string;
  private static readonly REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  constructor(value: string) {
    if (!value || !Email.REGEX.test(value)) {
      throw new ValidationException('Must be a valid email address');
    }
    if (value.length > 200) {
      throw new ValidationException('Email must not exceed 200 characters');
    }
    this.value = value.toLowerCase().trim();
  }

  toString(): string { return this.value; }
  equals(other: Email): boolean { return this.value === other.value; }
}
