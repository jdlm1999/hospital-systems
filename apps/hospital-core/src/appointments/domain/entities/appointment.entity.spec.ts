import { Appointment, AppointmentStatus } from './appointment.entity';

const makeProps = (overrides: any = {}) => ({
  id: 'appt-1',
  patientId: 'patient-1',
  doctorId: 'doctor-1',
  appointmentDate: new Date('2026-05-01T10:00:00Z'),
  status: AppointmentStatus.PROGRAMADA,
  statusUpdatedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

describe('Appointment Entity', () => {
  it('should create appointment with PROGRAMADA status', () => {
    const appt = Appointment.create({
      id: 'appt-1',
      patientId: 'patient-1',
      doctorId: 'doctor-1',
      appointmentDate: new Date('2026-05-01T10:00:00Z'),
    });
    expect(appt.status).toBe(AppointmentStatus.PROGRAMADA);
    expect(appt.statusUpdatedAt).toBeNull();
    expect(appt.isProgramada).toBe(true);
  });

  it('should reconstitute from props', () => {
    const appt = Appointment.reconstitute(makeProps());
    expect(appt.id).toBe('appt-1');
    expect(appt.patientId).toBe('patient-1');
    expect(appt.doctorId).toBe('doctor-1');
  });

  it('should update status to ASISTIO and record timestamp', () => {
    const appt = Appointment.reconstitute(makeProps());
    const updated = appt.updateStatus(AppointmentStatus.ASISTIO);
    expect(updated.status).toBe(AppointmentStatus.ASISTIO);
    expect(updated.statusUpdatedAt).toBeInstanceOf(Date);
    expect(updated.isProgramada).toBe(false);
  });

  it('should update status to NO_ASISTIO', () => {
    const appt = Appointment.reconstitute(makeProps());
    const updated = appt.updateStatus(AppointmentStatus.NO_ASISTIO);
    expect(updated.status).toBe(AppointmentStatus.NO_ASISTIO);
  });

  it('should throw if updating non-PROGRAMADA appointment', () => {
    const appt = Appointment.reconstitute(makeProps({ status: AppointmentStatus.ASISTIO }));
    expect(() => appt.updateStatus(AppointmentStatus.NO_ASISTIO)).toThrow(
      'Only PROGRAMADA appointments can be updated',
    );
  });

  it('should expose all getters correctly', () => {
    const date = new Date('2026-05-01T10:00:00Z');
    const appt = Appointment.reconstitute(makeProps({ appointmentDate: date }));
    expect(appt.appointmentDate).toEqual(date);
    expect(appt.createdAt).toBeInstanceOf(Date);
    expect(appt.updatedAt).toBeInstanceOf(Date);
  });
});
