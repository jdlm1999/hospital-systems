import { RequestAppointmentHandler } from './request-appointment.handler';
import { GetAppointmentRequestHandler } from './get-appointment-request.handler';
import { ProcessAppointmentRequestHandler } from './process-appointment-request.handler';
import { RequestAppointmentCommand } from '../commands/request-appointment.command';
import { GetAppointmentRequestQuery } from '../queries/get-appointment-request.query';
import { IAppointmentRequestRepository } from '../../domain/repositories/appointment-request.repository.interface';
import { IAppointmentRepository } from '../../domain/repositories/appointment.repository.interface';
import { IDoctorRepository } from '../../../doctors/domain/repositories/doctor.repository.interface';
import { IPatientRepository } from '../../../patients/domain/repositories/patient.repository.interface';
import { AppointmentRequest, AppointmentRequestStatus } from '../../domain/entities/appointment-request.entity';
import { Appointment, AppointmentStatus } from '../../domain/entities/appointment.entity';
import { IAppointmentRequestQueue } from '@app/shared/interfaces/appointment-request-queue.interface';
import { IEventBus } from '@app/shared/interfaces/event-bus.interface';
import { NotFoundException } from '@app/shared/exceptions/not-found.exception';
import { ConflictException } from '@app/shared/exceptions/conflict.exception';
import { AppointmentRequestProcessedEvent } from '@app/shared/events/appointment-request-processed.event';
import { AppointmentCreatedEvent } from '@app/shared/events/appointment-created.event';

const buildRequestRepo = (): jest.Mocked<IAppointmentRequestRepository> => ({
  save: jest.fn(),
  findById: jest.fn(),
  update: jest.fn(),
});

const buildAppointmentRepo = (): jest.Mocked<IAppointmentRepository> => ({
  findById: jest.fn(),
  findByPatientIdNumber: jest.fn(),
  findByDate: jest.fn(),
  findAll: jest.fn(),
  createWithLock: jest.fn(),
  updateStatus: jest.fn(),
  save: jest.fn(),
  delete: jest.fn(),
  addMedicalOrder: jest.fn(),
  findOrdersByAppointment: jest.fn(),
});

const buildDoctorRepo = (): jest.Mocked<IDoctorRepository> => ({
  findById: jest.fn(),
  findByIdNumber: jest.fn(),
  findAll: jest.fn(),
  findAvailableByDate: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  existsByIdNumber: jest.fn(),
  existsByEmail: jest.fn(),
  existsByLicense: jest.fn(),
});

const buildPatientRepo = (): jest.Mocked<IPatientRepository> => ({
  findById: jest.fn(),
  findByIdNumber: jest.fn(),
  findAll: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  existsByIdNumber: jest.fn(),
  existsByEmail: jest.fn(),
});

const mockRequestPending = (overrides: any = {}) =>
  AppointmentRequest.reconstitute({
    id: 'req-uuid-1',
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

const mockAppointment = () =>
  Appointment.reconstitute({
    id: 'appt-uuid-1',
    patientId: 'patient-uuid-1',
    doctorId: 'doctor-uuid-1',
    appointmentDate: new Date('2026-05-01T10:00:00Z'),
    status: AppointmentStatus.PROGRAMADA,
    statusUpdatedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

// ─────────────────────────────────────────────────────────────────────────────
describe('RequestAppointmentHandler', () => {
  let requestRepo: jest.Mocked<IAppointmentRequestRepository>;
  let queue: jest.Mocked<IAppointmentRequestQueue>;

  beforeEach(() => {
    requestRepo = buildRequestRepo();
    queue = { enqueue: jest.fn().mockResolvedValue(undefined) };
  });

  it('should save a PENDING request and enqueue it', async () => {
    const saved = mockRequestPending();
    requestRepo.save.mockResolvedValue(saved);

    const handler = new RequestAppointmentHandler(requestRepo, queue);
    const result = await handler.execute(
      new RequestAppointmentCommand('12345678', '99887766', new Date('2026-05-01T10:00:00Z'), 'user-uuid-1', 'ADMIN'),
    );

    expect(requestRepo.save).toHaveBeenCalledTimes(1);
    expect(queue.enqueue).toHaveBeenCalledWith(saved.id);
    expect(result.status).toBe(AppointmentRequestStatus.PENDING);
  });

  it('should propagate error when queue.enqueue fails', async () => {
    const saved = mockRequestPending();
    requestRepo.save.mockResolvedValue(saved);
    queue.enqueue.mockRejectedValue(new Error('RabbitMQ channel not available'));

    const handler = new RequestAppointmentHandler(requestRepo, queue);
    await expect(
      handler.execute(new RequestAppointmentCommand('12345678', '99887766', new Date(), 'user-1', 'ADMIN')),
    ).rejects.toThrow('RabbitMQ channel not available');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('GetAppointmentRequestHandler', () => {
  it('should return AppointmentRequest when found', async () => {
    const requestRepo = buildRequestRepo();
    const request = mockRequestPending();
    requestRepo.findById.mockResolvedValue(request);

    const handler = new GetAppointmentRequestHandler(requestRepo);
    const result = await handler.execute(new GetAppointmentRequestQuery('req-uuid-1'));

    expect(requestRepo.findById).toHaveBeenCalledWith('req-uuid-1');
    expect(result.id).toBe('req-uuid-1');
  });

  it('should throw NotFoundException when request not found', async () => {
    const requestRepo = buildRequestRepo();
    requestRepo.findById.mockResolvedValue(null);

    const handler = new GetAppointmentRequestHandler(requestRepo);
    await expect(handler.execute(new GetAppointmentRequestQuery('ghost-id'))).rejects.toThrow(NotFoundException);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('ProcessAppointmentRequestHandler', () => {
  let requestRepo: jest.Mocked<IAppointmentRequestRepository>;
  let apptRepo: jest.Mocked<IAppointmentRepository>;
  let doctorRepo: jest.Mocked<IDoctorRepository>;
  let patientRepo: jest.Mocked<IPatientRepository>;
  let mockDataSource: any;
  let mockEventBus: jest.Mocked<IEventBus>;

  beforeEach(() => {
    requestRepo = buildRequestRepo();
    apptRepo = buildAppointmentRepo();
    doctorRepo = buildDoctorRepo();
    patientRepo = buildPatientRepo();
    mockDataSource = { transaction: jest.fn() };
    mockEventBus = { publish: jest.fn().mockResolvedValue(undefined) };
  });

  it('should complete request when doctor and patient exist and no conflict', async () => {
    const request = mockRequestPending();
    requestRepo.findById.mockResolvedValue(request);
    doctorRepo.findByIdNumber.mockResolvedValue({ id: 'doctor-uuid-1' } as any);
    patientRepo.findByIdNumber.mockResolvedValue({ id: 'patient-uuid-1' } as any);
    apptRepo.createWithLock.mockResolvedValue(mockAppointment());

    const completed = request.complete('appt-uuid-1');
    requestRepo.update.mockResolvedValue(completed);

    const handler = new ProcessAppointmentRequestHandler(
      requestRepo, apptRepo, doctorRepo, patientRepo, mockDataSource, mockEventBus,
    );
    await handler.process('req-uuid-1');

    expect(apptRepo.createWithLock).toHaveBeenCalledTimes(1);
    expect(requestRepo.update).toHaveBeenCalledTimes(1);
    const updatedArg = requestRepo.update.mock.calls[0][0] as AppointmentRequest;
    expect(updatedArg.status).toBe(AppointmentRequestStatus.COMPLETED);
  });

  it('should fail request when doctor not found', async () => {
    const request = mockRequestPending();
    requestRepo.findById.mockResolvedValue(request);
    doctorRepo.findByIdNumber.mockResolvedValue(null);

    const failed = request.fail('Doctor with ID 99887766 not found');
    requestRepo.update.mockResolvedValue(failed);
    requestRepo.findById.mockResolvedValueOnce(request).mockResolvedValueOnce(request);

    const handler = new ProcessAppointmentRequestHandler(
      requestRepo, apptRepo, doctorRepo, patientRepo, mockDataSource, mockEventBus,
    );
    await handler.process('req-uuid-1');

    expect(apptRepo.createWithLock).not.toHaveBeenCalled();
    const updatedArg = requestRepo.update.mock.calls[0][0] as AppointmentRequest;
    expect(updatedArg.status).toBe(AppointmentRequestStatus.FAILED);
  });

  it('should fail request when patient not found', async () => {
    const request = mockRequestPending();
    requestRepo.findById.mockResolvedValue(request);
    doctorRepo.findByIdNumber.mockResolvedValue({ id: 'doctor-uuid-1' } as any);
    patientRepo.findByIdNumber.mockResolvedValue(null);

    const failed = request.fail('Patient with ID 12345678 not found');
    requestRepo.update.mockResolvedValue(failed);
    requestRepo.findById.mockResolvedValueOnce(request).mockResolvedValueOnce(request);

    const handler = new ProcessAppointmentRequestHandler(
      requestRepo, apptRepo, doctorRepo, patientRepo, mockDataSource, mockEventBus,
    );
    await handler.process('req-uuid-1');

    expect(apptRepo.createWithLock).not.toHaveBeenCalled();
    const updatedArg = requestRepo.update.mock.calls[0][0] as AppointmentRequest;
    expect(updatedArg.status).toBe(AppointmentRequestStatus.FAILED);
  });

  it('should fail request when pessimistic lock detects conflict', async () => {
    const request = mockRequestPending();
    requestRepo.findById.mockResolvedValue(request);
    doctorRepo.findByIdNumber.mockResolvedValue({ id: 'doctor-uuid-1' } as any);
    patientRepo.findByIdNumber.mockResolvedValue({ id: 'patient-uuid-1' } as any);
    apptRepo.createWithLock.mockRejectedValue(
      new ConflictException('Doctor already has an appointment at this time'),
    );

    requestRepo.findById
      .mockResolvedValueOnce(request)
      .mockResolvedValueOnce(request);
    const failed = request.fail('Doctor already has an appointment at this time');
    requestRepo.update.mockResolvedValue(failed);

    const handler = new ProcessAppointmentRequestHandler(
      requestRepo, apptRepo, doctorRepo, patientRepo, mockDataSource, mockEventBus,
    );
    await handler.process('req-uuid-1');

    const updatedArg = requestRepo.update.mock.calls[0][0] as AppointmentRequest;
    expect(updatedArg.status).toBe(AppointmentRequestStatus.FAILED);
    expect(updatedArg.failureReason).toContain('Doctor already has an appointment');
  });

  it('should skip processing when request is not found', async () => {
    requestRepo.findById.mockResolvedValue(null);

    const handler = new ProcessAppointmentRequestHandler(
      requestRepo, apptRepo, doctorRepo, patientRepo, mockDataSource, mockEventBus,
    );
    await handler.process('ghost-req-id');

    expect(apptRepo.createWithLock).not.toHaveBeenCalled();
    expect(requestRepo.update).not.toHaveBeenCalled();
  });

  it('should skip processing when request is already COMPLETED (idempotency)', async () => {
    const completed = AppointmentRequest.reconstitute({
      id: 'req-1',
      patientIdNumber: '12345678',
      doctorIdNumber: '99887766',
      appointmentDate: new Date(),
      status: AppointmentRequestStatus.COMPLETED,
      appointmentId: 'appt-1',
      failureReason: null,
      requestedBy: 'user-1',
      requestedByRole: 'ADMIN',
      createdAt: new Date(),
      processedAt: new Date(),
    });
    requestRepo.findById.mockResolvedValue(completed);

    const handler = new ProcessAppointmentRequestHandler(
      requestRepo, apptRepo, doctorRepo, patientRepo, mockDataSource, mockEventBus,
    );
    await handler.process('req-1');

    expect(apptRepo.createWithLock).not.toHaveBeenCalled();
    expect(requestRepo.update).not.toHaveBeenCalled();
  });

  it('should publish AppointmentCreatedEvent and AppointmentRequestProcessedEvent on success', async () => {
    const request = mockRequestPending();
    requestRepo.findById.mockResolvedValue(request);
    doctorRepo.findByIdNumber.mockResolvedValue({ id: 'doctor-uuid-1' } as any);
    patientRepo.findByIdNumber.mockResolvedValue({ id: 'patient-uuid-1' } as any);
    apptRepo.createWithLock.mockResolvedValue(mockAppointment());
    const completed = request.complete('appt-uuid-1');
    requestRepo.update.mockResolvedValue(completed);

    const handler = new ProcessAppointmentRequestHandler(
      requestRepo, apptRepo, doctorRepo, patientRepo, mockDataSource, mockEventBus,
    );
    await handler.process('req-uuid-1');

    // Wait for fire-and-forget promises to settle
    await new Promise(process.nextTick);

    expect(mockEventBus.publish).toHaveBeenCalledTimes(2);
    const calls = mockEventBus.publish.mock.calls.map((c) => c[0]);
    expect(calls.some((e) => e instanceof AppointmentCreatedEvent)).toBe(true);
    expect(calls.some((e) => e instanceof AppointmentRequestProcessedEvent)).toBe(true);

    const processed = calls.find((e) => e instanceof AppointmentRequestProcessedEvent) as AppointmentRequestProcessedEvent;
    expect(processed.status).toBe('COMPLETED');
    expect(processed.requestId).toBe('req-uuid-1');
  });

  it('should still update request as COMPLETED even if event bus publish fails', async () => {
    const request = mockRequestPending();
    requestRepo.findById.mockResolvedValue(request);
    doctorRepo.findByIdNumber.mockResolvedValue({ id: 'doctor-uuid-1' } as any);
    patientRepo.findByIdNumber.mockResolvedValue({ id: 'patient-uuid-1' } as any);
    apptRepo.createWithLock.mockResolvedValue(mockAppointment());
    const completed = request.complete('appt-uuid-1');
    requestRepo.update.mockResolvedValue(completed);
    mockEventBus.publish.mockRejectedValue(new Error('RabbitMQ channel not available'));

    const handler = new ProcessAppointmentRequestHandler(
      requestRepo, apptRepo, doctorRepo, patientRepo, mockDataSource, mockEventBus,
    );
    await handler.process('req-uuid-1');

    const updatedArg = requestRepo.update.mock.calls[0][0] as AppointmentRequest;
    expect(updatedArg.status).toBe(AppointmentRequestStatus.COMPLETED);
  });
});
