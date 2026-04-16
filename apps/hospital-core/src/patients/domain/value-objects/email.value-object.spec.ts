import { Email } from './email.value-object';
import { ValidationException } from '@app/shared/exceptions/validation.exception';

describe('Email', () => {
  it('should create valid email and normalize to lowercase', () => {
    const email = new Email('Doctor@Hospital.COM');
    expect(email.toString()).toBe('doctor@hospital.com');
  });

  it('should throw for invalid email format', () => {
    expect(() => new Email('notanemail')).toThrow(ValidationException);
    expect(() => new Email('missing@domain')).toThrow(ValidationException);
    expect(() => new Email('@nodomain.com')).toThrow(ValidationException);
  });

  it('should throw if empty', () => {
    expect(() => new Email('')).toThrow(ValidationException);
  });

  it('should throw if exceeds 200 characters', () => {
    const long = 'a'.repeat(195) + '@b.com';
    expect(() => new Email(long)).toThrow(ValidationException);
  });

  it('should compare equality correctly', () => {
    const a = new Email('test@test.com');
    const b = new Email('TEST@TEST.COM');
    expect(a.equals(b)).toBe(true);
  });
});
