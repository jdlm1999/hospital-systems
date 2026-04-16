import { AppointmentRequest, AppointmentRequestStatus } from './appointment-request.entity';

const makeProps = (overrides: any = {}) => ({
  id: 'req-1',
  patientIdNumber: '12345678',
  doctorIdNumber: '99887766',
  appointmentDate: new Date('2026-05-01T10:00:00Z'),
  status: AppointmentRequestStatus.PENDING,
  appointmentId: null,
  failureReason: null,
  requestedBy: 'user-uuid-1',
  requestedByRole: 'ADMIN',
  createdAt: new Date(),
  processedAt: null,
  ...overrides,
});

describe('AppointmentRequest Entity', () => {
  it('should create a PENDING request', () => {
    const req = AppointmentRequest.create({
      id: 'req-1',
      patientIdNumber: '12345678',
      doctorIdNumber: '99887766',
      appointmentDate: new Date('2026-05-01T10:00:00Z'),
      requestedBy: 'user-uuid-1',
      requestedByRole: 'ADMIN',
    });
    expect(req.status).toBe(AppointmentRequestStatus.PENDING);
    expect(req.appointmentId).toBeNull();
    expect(req.failureReason).toBeNull();
    expect(req.processedAt).toBeNull();
    expect(req.isPending).toBe(true);
  });

  it('should reconstitute from props', () => {
    const req = AppointmentRequest.reconstitute(makeProps());
    expect(req.id).toBe('req-1');
    expect(req.patientIdNumber).toBe('12345678');
    expect(req.doctorIdNumber).toBe('99887766');
    expect(req.requestedBy).toBe('user-uuid-1');
    expect(req.requestedByRole).toBe('ADMIN');
  });

  it('should complete a PENDING request with appointmentId', () => {
    const req = AppointmentRequest.reconstitute(makeProps());
    const completed = req.complete('appt-uuid-1');
    expect(completed.status).toBe(AppointmentRequestStatus.COMPLETED);
    expect(completed.appointmentId).toBe('appt-uuid-1');
    expect(completed.processedAt).toBeInstanceOf(Date);
    expect(completed.isPending).toBe(false);
  });

  it('should fail a PENDING request with reason', () => {
    const req = AppointmentRequest.reconstitute(makeProps());
    const failed = req.fail('Doctor not available');
    expect(failed.status).toBe(AppointmentRequestStatus.FAILED);
    expect(failed.failureReason).toBe('Doctor not available');
    expect(failed.processedAt).toBeInstanceOf(Date);
    expect(failed.isPending).toBe(false);
  });

  it('should throw when completing a non-PENDING request', () => {
    const req = AppointmentRequest.reconstitute(makeProps({ status: AppointmentRequestStatus.COMPLETED, appointmentId: 'appt-1' }));
    expect(() => req.complete('appt-2')).toThrow('Only PENDING requests can be completed');
  });

  it('should throw when failing a non-PENDING request', () => {
    const req = AppointmentRequest.reconstitute(makeProps({ status: AppointmentRequestStatus.FAILED, failureReason: 'x' }));
    expect(() => req.fail('another reason')).toThrow('Only PENDING requests can be failed');
  });

  it('should expose all getters correctly', () => {
    const date = new Date('2026-05-01T10:00:00Z');
    const req = AppointmentRequest.reconstitute(makeProps({ appointmentDate: date }));
    expect(req.appointmentDate).toEqual(date);
    expect(req.createdAt).toBeInstanceOf(Date);
  });
});
