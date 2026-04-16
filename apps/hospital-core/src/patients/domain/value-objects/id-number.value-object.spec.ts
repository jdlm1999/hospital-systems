import { IdNumber } from './id-number.value-object';
import { ValidationException } from '@app/shared/exceptions/validation.exception';

describe('IdNumber', () => {
  it('should create valid id number', () => {
    const id = new IdNumber('12345678');
    expect(id.toString()).toBe('12345678');
  });

  it('should throw if contains letters', () => {
    expect(() => new IdNumber('123abc')).toThrow(ValidationException);
  });

  it('should throw if empty', () => {
    expect(() => new IdNumber('')).toThrow(ValidationException);
  });

  it('should throw if exceeds 20 characters', () => {
    expect(() => new IdNumber('123456789012345678901')).toThrow(ValidationException);
  });

  it('should compare equality correctly', () => {
    const a = new IdNumber('123');
    const b = new IdNumber('123');
    const c = new IdNumber('456');
    expect(a.equals(b)).toBe(true);
    expect(a.equals(c)).toBe(false);
  });
});
