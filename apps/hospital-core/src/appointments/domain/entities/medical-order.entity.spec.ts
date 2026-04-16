import { MedicalOrder } from './medical-order.entity';

describe('MedicalOrder Entity', () => {
  it('should create a medical order with all fields', () => {
    const expiry = new Date('2026-06-01');
    const order = MedicalOrder.create({
      id: 'order-1',
      appointmentId: 'appt-1',
      description: 'Reposo absoluto',
      expiryDate: expiry,
      specialty: 'Medicina General',
    });
    expect(order.id).toBe('order-1');
    expect(order.appointmentId).toBe('appt-1');
    expect(order.description).toBe('Reposo absoluto');
    expect(order.expiryDate).toEqual(expiry);
    expect(order.specialty).toBe('Medicina General');
    expect(order.createdAt).toBeInstanceOf(Date);
  });

  it('should reconstitute from props', () => {
    const props = {
      id: 'order-2',
      appointmentId: 'appt-2',
      description: 'Examen de sangre',
      expiryDate: new Date(),
      specialty: 'Laboratorio',
      createdAt: new Date(),
    };
    const order = MedicalOrder.reconstitute(props);
    expect(order.id).toBe('order-2');
    expect(order.specialty).toBe('Laboratorio');
  });
});
