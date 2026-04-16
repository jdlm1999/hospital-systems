import { Patient } from './patient.entity';
import { ValidationException } from '@app/shared/exceptions/validation.exception';

const baseRaw = {
  id: 'uuid-1',
  idNumber: '12345678',
  firstName: 'John',
  lastName: 'Doe',
  email: 'john.doe@email.com',
  phone: '3001234567',
  address: 'Calle 123',
  city: 'Bogotá',
};

describe('Patient Entity', () => {
  it('should create a valid patient', () => {
    const p = Patient.create(baseRaw);
    expect(p.id).toBe('uuid-1');
    expect(p.firstName).toBe('John');
    expect(p.fullName).toBe('John Doe');
    expect(p.email.toString()).toBe('john.doe@email.com');
    expect(p.idNumber.toString()).toBe('12345678');
  });

  it('should trim whitespace from string fields on create', () => {
    const p = Patient.create({ ...baseRaw, firstName: '  Ana  ', city: ' Medellín ' });
    expect(p.firstName).toBe('Ana');
    expect(p.city).toBe('Medellín');
  });

  it('should throw ValidationException for invalid idNumber', () => {
    expect(() => Patient.create({ ...baseRaw, idNumber: 'abc' })).toThrow(ValidationException);
  });

  it('should throw ValidationException for invalid email', () => {
    expect(() => Patient.create({ ...baseRaw, email: 'not-an-email' })).toThrow(ValidationException);
  });

  it('should update allowed fields', () => {
    const p = Patient.create(baseRaw);
    const updated = p.update({ firstName: 'Jane', city: 'Cali' });
    expect(updated.firstName).toBe('Jane');
    expect(updated.city).toBe('Cali');
    expect(updated.lastName).toBe('Doe'); // unchanged
  });

  it('should update phone, address and lastName fields', () => {
    const p = Patient.create(baseRaw);
    const updated = p.update({
      lastName: 'Smith',
      phone: '3009876543',
      address: 'Carrera 15 #20-30',
    });
    expect(updated.lastName).toBe('Smith');
    expect(updated.phone).toBe('3009876543');
    expect(updated.address).toBe('Carrera 15 #20-30');
    expect(updated.firstName).toBe('John'); // unchanged
  });

  it('should update email via value object validation', () => {
    const p = Patient.create(baseRaw);
    const updated = p.update({ email: 'NEW@EMAIL.COM' });
    expect(updated.email.toString()).toBe('new@email.com');
  });

  it('should expose createdAt and updatedAt', () => {
    const p = Patient.create(baseRaw);
    expect(p.createdAt).toBeInstanceOf(Date);
    expect(p.updatedAt).toBeInstanceOf(Date);
  });

  it('should reconstitute from existing props', () => {
    const p = Patient.create(baseRaw);
    const props = {
      id: p.id, idNumber: p.idNumber, firstName: p.firstName,
      lastName: p.lastName, email: p.email, phone: p.phone,
      address: p.address, city: p.city, createdAt: p.createdAt, updatedAt: p.updatedAt,
    };
    const reconstituted = Patient.reconstitute(props);
    expect(reconstituted.id).toBe(p.id);
    expect(reconstituted.fullName).toBe('John Doe');
  });
});
