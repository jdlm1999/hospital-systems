import { Doctor } from './doctor.entity';
import { ValidationException } from '@app/shared/exceptions/validation.exception';

const baseRaw = {
  id: 'doc-uuid-1',
  idNumber: '99887766',
  firstName: 'Ana',
  lastName: 'García',
  email: 'ana.garcia@hospital.com',
  phone: '3001112233',
  address: 'Av. El Dorado #68C-61',
  city: 'Bogotá',
  licenseNumber: 'MED-12345',
  hireDate: new Date('2020-01-15'),
};

describe('Doctor Entity', () => {
  it('should create a valid doctor', () => {
    const d = Doctor.create(baseRaw);
    expect(d.id).toBe('doc-uuid-1');
    expect(d.licenseNumber).toBe('MED-12345');
    expect(d.fullName).toBe('Ana García');
    expect(d.hireDate).toEqual(new Date('2020-01-15'));
  });

  it('should trim whitespace on create', () => {
    const d = Doctor.create({ ...baseRaw, firstName: '  Carlos  ' });
    expect(d.firstName).toBe('Carlos');
  });

  it('should throw for invalid idNumber', () => {
    expect(() => Doctor.create({ ...baseRaw, idNumber: 'letters' })).toThrow(ValidationException);
  });

  it('should throw for invalid email', () => {
    expect(() => Doctor.create({ ...baseRaw, email: 'bademail' })).toThrow(ValidationException);
  });

  it('should update doctor fields', () => {
    const d = Doctor.create(baseRaw);
    const updated = d.update({ firstName: 'María', licenseNumber: 'MED-99999' });
    expect(updated.firstName).toBe('María');
    expect(updated.licenseNumber).toBe('MED-99999');
    expect(updated.lastName).toBe('García');
  });

  it('should update phone, address, city and email fields', () => {
    const d = Doctor.create(baseRaw);
    const updated = d.update({
      lastName: 'Rodríguez',
      email: 'nueva@hospital.com',
      phone: '3009876543',
      address: 'Cra. 50 #30-20',
      city: 'Medellín',
    });
    expect(updated.lastName).toBe('Rodríguez');
    expect(updated.email.toString()).toBe('nueva@hospital.com');
    expect(updated.phone).toBe('3009876543');
    expect(updated.address).toBe('Cra. 50 #30-20');
    expect(updated.city).toBe('Medellín');
    expect(updated.firstName).toBe('Ana'); // unchanged
  });

  it('should reconstitute from props', () => {
    const d = Doctor.create(baseRaw);
    const props = {
      id: d.id, idNumber: d.idNumber, firstName: d.firstName, lastName: d.lastName,
      email: d.email, phone: d.phone, address: d.address, city: d.city,
      licenseNumber: d.licenseNumber, hireDate: d.hireDate,
      createdAt: d.createdAt, updatedAt: d.updatedAt,
    };
    const r = Doctor.reconstitute(props);
    expect(r.id).toBe(d.id);
    expect(r.licenseNumber).toBe('MED-12345');
  });

  it('should expose all getters', () => {
    const d = Doctor.create(baseRaw);
    expect(d.email.toString()).toBe('ana.garcia@hospital.com');
    expect(d.idNumber.toString()).toBe('99887766');
    expect(d.phone).toBe('3001112233');
    expect(d.address).toBeDefined();
    expect(d.city).toBe('Bogotá');
    expect(d.createdAt).toBeInstanceOf(Date);
    expect(d.updatedAt).toBeInstanceOf(Date);
  });
});
