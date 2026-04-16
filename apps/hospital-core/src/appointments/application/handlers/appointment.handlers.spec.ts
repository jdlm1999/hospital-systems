import { CreateAppointmentHandler } from './create-appointment.handler';
import { UpdateAppointmentStatusHandler } from './update-appointment-status.handler';
import { AddMedicalOrderHandler } from './add-medical-order.handler';
import { GetAppointmentByIdHandler, ListAppointmentsHandler, FindAppointmentsByPatientHandler, FindAppointmentsByDateHandler, GetMedicalOrdersHandler } from './get-appointment.handler';
import { DeleteAppointmentHandler } from './delete-appointment.handler';
import { CreateAppointmentCommand } from '../commands/create-appointment.command';
import { UpdateAppointmentStatusCommand } from '../commands/update-appointment-status.command';
import { AddMedicalOrderCommand } from '../commands/add-medical-order.command';
import { DeleteAppointmentCommand } from '../commands/delete-appointment.command';
import { GetAppointmentByIdQuery, ListAppointmentsQuery, FindAppointmentsByPatientQuery, FindAppointmentsByDateQuery, GetMedicalOrdersQuery } from '../queries/get-appointment.query';
import { IAppointmentRepository } from '../../domain/repositories/appointment.repository.interface';
import { IDoctorRepository } from '../../../doctors/domain/repositories/doctor.repository.interface';
import { IPatientRepository } from '../../../patients/domain/repositories/patient.repository.interface';
import { Appointment, AppointmentStatus } from '../../domain/entities/appointment.entity';
import { NotFoundException } from '@app/shared/exceptions/not-found.exception';
import { ConflictException } from '@app/shared/exceptions/conflict.exception';
import { ForbiddenException } from '@app/shared/exceptions/forbidden.exception';
import { IEventBus } from '@app/shared/interfaces/event-bus.interface';
import { AppointmentCreatedEvent } from '@app/shared/events/appointment-created.event';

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

const mockAppointment = (overrides: Partial<any> = {}) =>
  Appointment.reconstitute({
    id: 'appt-uuid-1',
    patientId: 'patient-uuid-1',
    doctorId: 'doctor-uuid-1',
    appointmentDate: new Date('2026-05-01T10:00:00Z'),
    status: AppointmentStatus.PROGRAMADA,
    statusUpdatedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  });

describe('CreateAppointmentHandler', () => {
  let apptRepo: jest.Mocked<IAppointmentRepository>;
  let doctorRepo: jest.Mocked<IDoctorRepository>;
  let patientRepo: jest.Mocked<IPatientRepository>;
  let mockDataSource: any;
  let mockEventBus: jest.Mocked<IEventBus>;

  beforeEach(() => {
    apptRepo = buildAppointmentRepo();
    doctorRepo = buildDoctorRepo();
    patientRepo = buildPatientRepo();
    mockDataSource = { transaction: jest.fn() };
    mockEventBus = { publish: jest.fn().mockResolvedValue(undefined) };
  });

  it('should create appointment when doctor and patient exist and doctor is available', async () => {
    const doctor = { id: 'doctor-uuid-1', idNumber: { toString: () => '99887766' } };
    const patient = { id: 'patient-uuid-1', idNumber: { toString: () => '12345678' } };
    doctorRepo.findByIdNumber.mockResolvedValue(doctor as any);
    patientRepo.findByIdNumber.mockResolvedValue(patient as any);

    const createdAppt = mockAppointment();
    mockDataSource.transaction.mockImplementation(async (cb: Function) => cb({ manager: {} }));
    apptRepo.createWithLock.mockResolvedValue(createdAppt);

    const handler = new CreateAppointmentHandler(apptRepo, doctorRepo, patientRepo, mockDataSource, mockEventBus);
    const result = await handler.execute(
      new CreateAppointmentCommand('12345678', '99887766', new Date('2026-05-01T10:00:00Z')),
    );

    expect(doctorRepo.findByIdNumber).toHaveBeenCalledWith('99887766');
    expect(patientRepo.findByIdNumber).toHaveBeenCalledWith('12345678');
    expect(result.status).toBe(AppointmentStatus.PROGRAMADA);
  });

  it('should publish AppointmentCreatedEvent after successful appointment creation', async () => {
    const doctor = { id: 'doctor-uuid-1', idNumber: { toString: () => '99887766' } };
    const patient = { id: 'patient-uuid-1', idNumber: { toString: () => '12345678' } };
    doctorRepo.findByIdNumber.mockResolvedValue(doctor as any);
    patientRepo.findByIdNumber.mockResolvedValue(patient as any);
    apptRepo.createWithLock.mockResolvedValue(mockAppointment());

    const handler = new CreateAppointmentHandler(apptRepo, doctorRepo, patientRepo, mockDataSource, mockEventBus);
    await handler.execute(
      new CreateAppointmentCommand('12345678', '99887766', new Date('2026-05-01T10:00:00Z')),
    );

    expect(mockEventBus.publish).toHaveBeenCalledTimes(1);
    const publishedEvent = mockEventBus.publish.mock.calls[0][0] as AppointmentCreatedEvent;
    expect(publishedEvent).toBeInstanceOf(AppointmentCreatedEvent);
    expect(publishedEvent.appointmentId).toBe('appt-uuid-1');
    expect(publishedEvent.patientId).toBe('patient-uuid-1');
    expect(publishedEvent.doctorId).toBe('doctor-uuid-1');
    expect(publishedEvent.eventName).toBe('appointment.created');
  });

  it('should NOT publish event when appointment creation fails (pessimistic lock conflict)', async () => {
    doctorRepo.findByIdNumber.mockResolvedValue({ id: 'doctor-uuid-1' } as any);
    patientRepo.findByIdNumber.mockResolvedValue({ id: 'patient-uuid-1' } as any);
    apptRepo.createWithLock.mockRejectedValue(new ConflictException('Doctor already has an appointment at this time'));

    const handler = new CreateAppointmentHandler(apptRepo, doctorRepo, patientRepo, mockDataSource, mockEventBus);
    await expect(
      handler.execute(new CreateAppointmentCommand('12345678', '99887766', new Date('2026-05-01T10:00:00Z'))),
    ).rejects.toThrow(ConflictException);

    expect(mockEventBus.publish).not.toHaveBeenCalled();
  });

  it('should still return appointment even if event bus publish fails (fire-and-forget resilience)', async () => {
    const doctor = { id: 'doctor-uuid-1', idNumber: { toString: () => '99887766' } };
    const patient = { id: 'patient-uuid-1', idNumber: { toString: () => '12345678' } };
    doctorRepo.findByIdNumber.mockResolvedValue(doctor as any);
    patientRepo.findByIdNumber.mockResolvedValue(patient as any);
    apptRepo.createWithLock.mockResolvedValue(mockAppointment());
    mockEventBus.publish.mockRejectedValue(new Error('RabbitMQ channel not available'));

    const handler = new CreateAppointmentHandler(apptRepo, doctorRepo, patientRepo, mockDataSource, mockEventBus);
    const result = await handler.execute(
      new CreateAppointmentCommand('12345678', '99887766', new Date('2026-05-01T10:00:00Z')),
    );

    // Appointment created successfully despite event bus failure
    expect(result.status).toBe(AppointmentStatus.PROGRAMADA);
  });

  it('should throw NotFoundException when doctor not found', async () => {
    doctorRepo.findByIdNumber.mockResolvedValue(null);
    const handler = new CreateAppointmentHandler(apptRepo, doctorRepo, patientRepo, mockDataSource, mockEventBus);
    await expect(
      handler.execute(new CreateAppointmentCommand('123', 'ghost-doc', new Date())),
    ).rejects.toThrow(NotFoundException);
  });

  it('should throw NotFoundException when patient not found', async () => {
    doctorRepo.findByIdNumber.mockResolvedValue({ id: 'doc-1' } as any);
    patientRepo.findByIdNumber.mockResolvedValue(null);
    const handler = new CreateAppointmentHandler(apptRepo, doctorRepo, patientRepo, mockDataSource, mockEventBus);
    await expect(
      handler.execute(new CreateAppointmentCommand('ghost-patient', '99887766', new Date())),
    ).rejects.toThrow(NotFoundException);
  });

  it('should throw ConflictException when doctor has appointment at same time (pessimistic lock)', async () => {
    doctorRepo.findByIdNumber.mockResolvedValue({ id: 'doctor-uuid-1' } as any);
    patientRepo.findByIdNumber.mockResolvedValue({ id: 'patient-uuid-1' } as any);
    mockDataSource.transaction.mockImplementation(async (cb: Function) => cb({ manager: {} }));
    apptRepo.createWithLock.mockRejectedValue(new ConflictException('Doctor already has an appointment at this time'));

    const handler = new CreateAppointmentHandler(apptRepo, doctorRepo, patientRepo, mockDataSource, mockEventBus);
    await expect(
      handler.execute(new CreateAppointmentCommand('12345678', '99887766', new Date('2026-05-01T10:00:00Z'))),
    ).rejects.toThrow(ConflictException);
  });
});

describe('UpdateAppointmentStatusHandler', () => {
  it('should allow doctor to update their own appointment status', async () => {
    const apptRepo = buildAppointmentRepo();
    const appt = mockAppointment({ doctorId: 'doctor-uuid-1' });
    apptRepo.findById.mockResolvedValue(appt);
    apptRepo.save.mockImplementation(async (a) => a);

    const handler = new UpdateAppointmentStatusHandler(apptRepo);
    const result = await handler.execute(
      new UpdateAppointmentStatusCommand('appt-uuid-1', AppointmentStatus.ASISTIO, 'doctor-uuid-1', 'DOCTOR'),
    );
    expect(result.status).toBe(AppointmentStatus.ASISTIO);
  });

  it('should allow ADMIN to update any appointment status regardless of doctorId', async () => {
    const apptRepo = buildAppointmentRepo();
    apptRepo.findById.mockResolvedValue(mockAppointment({ doctorId: 'some-doctor-uuid' }));
    apptRepo.save.mockImplementation(async (a) => a);

    const handler = new UpdateAppointmentStatusHandler(apptRepo);
    const result = await handler.execute(
      new UpdateAppointmentStatusCommand('appt-uuid-1', AppointmentStatus.NO_ASISTIO, 'admin-uuid', 'ADMIN'),
    );
    expect(result.status).toBe(AppointmentStatus.NO_ASISTIO);
  });

  it('should throw ForbiddenException when wrong doctor tries to update', async () => {
    const apptRepo = buildAppointmentRepo();
    apptRepo.findById.mockResolvedValue(mockAppointment({ doctorId: 'real-doctor-id' }));

    const handler = new UpdateAppointmentStatusHandler(apptRepo);
    await expect(
      handler.execute(new UpdateAppointmentStatusCommand('appt-uuid-1', AppointmentStatus.ASISTIO, 'wrong-doctor-id', 'DOCTOR')),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should throw NotFoundException when appointment not found', async () => {
    const apptRepo = buildAppointmentRepo();
    apptRepo.findById.mockResolvedValue(null);
    const handler = new UpdateAppointmentStatusHandler(apptRepo);
    await expect(
      handler.execute(new UpdateAppointmentStatusCommand('ghost', AppointmentStatus.ASISTIO, 'doc-1', 'DOCTOR')),
    ).rejects.toThrow(NotFoundException);
  });

  it('should throw ValidationException when appointment is not PROGRAMADA', async () => {
    const apptRepo = buildAppointmentRepo();
    apptRepo.findById.mockResolvedValue(mockAppointment({ status: AppointmentStatus.ASISTIO, doctorId: 'doc-1' }));
    const handler = new UpdateAppointmentStatusHandler(apptRepo);
    await expect(
      handler.execute(new UpdateAppointmentStatusCommand('appt-uuid-1', AppointmentStatus.NO_ASISTIO, 'doc-1', 'DOCTOR')),
    ).rejects.toThrow('Only PROGRAMADA appointments can be updated');
  });
});

describe('AddMedicalOrderHandler', () => {
  it('should add medical order when doctor owns the appointment', async () => {
    const apptRepo = buildAppointmentRepo();
    const order = { id: 'order-1', appointmentId: 'appt-uuid-1', description: 'Rest', expiryDate: new Date(), specialty: 'General', createdAt: new Date() };
    apptRepo.findById.mockResolvedValue(mockAppointment({ doctorId: 'doc-1' }));
    apptRepo.addMedicalOrder.mockResolvedValue(order as any);

    const handler = new AddMedicalOrderHandler(apptRepo);
    const result = await handler.execute(
      new AddMedicalOrderCommand('appt-uuid-1', 'Rest', new Date(), 'General', 'doc-1', 'DOCTOR'),
    );
    expect(result).toHaveProperty('id', 'order-1');
  });

  it('should allow ADMIN to add medical order to any appointment', async () => {
    const apptRepo = buildAppointmentRepo();
    const order = { id: 'order-2', appointmentId: 'appt-uuid-1', description: 'Check-up', expiryDate: new Date(), specialty: 'Cardiology', createdAt: new Date() };
    apptRepo.findById.mockResolvedValue(mockAppointment({ doctorId: 'some-doctor-uuid' }));
    apptRepo.addMedicalOrder.mockResolvedValue(order as any);

    const handler = new AddMedicalOrderHandler(apptRepo);
    const result = await handler.execute(
      new AddMedicalOrderCommand('appt-uuid-1', 'Check-up', new Date(), 'Cardiology', 'admin-uuid', 'ADMIN'),
    );
    expect(result).toHaveProperty('id', 'order-2');
  });

  it('should throw ForbiddenException when wrong doctor tries to add order', async () => {
    const apptRepo = buildAppointmentRepo();
    apptRepo.findById.mockResolvedValue(mockAppointment({ doctorId: 'real-doc' }));
    const handler = new AddMedicalOrderHandler(apptRepo);
    await expect(
      handler.execute(new AddMedicalOrderCommand('appt-uuid-1', 'Desc', new Date(), 'General', 'wrong-doc', 'DOCTOR')),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should throw NotFoundException when appointment not found', async () => {
    const apptRepo = buildAppointmentRepo();
    apptRepo.findById.mockResolvedValue(null);
    const handler = new AddMedicalOrderHandler(apptRepo);
    await expect(
      handler.execute(new AddMedicalOrderCommand('ghost', 'Desc', new Date(), 'General', 'doc-1', 'DOCTOR')),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('Query Handlers', () => {
  it('GetAppointmentByIdHandler - should return appointment', async () => {
    const repo = buildAppointmentRepo();
    repo.findById.mockResolvedValue(mockAppointment());
    const handler = new GetAppointmentByIdHandler(repo);
    const result = await handler.execute(new GetAppointmentByIdQuery('appt-uuid-1'));
    expect(result).toBeDefined();
  });

  it('GetAppointmentByIdHandler - should throw NotFoundException', async () => {
    const repo = buildAppointmentRepo();
    repo.findById.mockResolvedValue(null);
    const handler = new GetAppointmentByIdHandler(repo);
    await expect(handler.execute(new GetAppointmentByIdQuery('ghost'))).rejects.toThrow(NotFoundException);
  });

  it('ListAppointmentsHandler - should return paginated list', async () => {
    const repo = buildAppointmentRepo();
    repo.findAll.mockResolvedValue({ data: [], total: 0, page: 1, limit: 10, totalPages: 0 });
    const handler = new ListAppointmentsHandler(repo);
    expect(await handler.execute(new ListAppointmentsQuery())).toHaveProperty('data');
  });

  it('FindAppointmentsByPatientHandler - should query by patient id number', async () => {
    const repo = buildAppointmentRepo();
    repo.findByPatientIdNumber.mockResolvedValue({ data: [mockAppointment()], total: 1, page: 1, limit: 10, totalPages: 1 });
    const handler = new FindAppointmentsByPatientHandler(repo);
    const result = await handler.execute(new FindAppointmentsByPatientQuery('12345678'));
    expect(result.data).toHaveLength(1);
  });

  it('FindAppointmentsByDateHandler - should query by date', async () => {
    const repo = buildAppointmentRepo();
    repo.findByDate.mockResolvedValue({ data: [], total: 0, page: 1, limit: 10, totalPages: 0 });
    const handler = new FindAppointmentsByDateHandler(repo);
    expect(await handler.execute(new FindAppointmentsByDateQuery(new Date()))).toHaveProperty('data');
  });

  it('GetMedicalOrdersHandler - should return orders for appointment', async () => {
    const repo = buildAppointmentRepo();
    repo.findById.mockResolvedValue(mockAppointment());
    repo.findOrdersByAppointment.mockResolvedValue([]);
    const handler = new GetMedicalOrdersHandler(repo);
    const result = await handler.execute(new GetMedicalOrdersQuery('appt-uuid-1'));
    expect(Array.isArray(result)).toBe(true);
  });

  it('GetMedicalOrdersHandler - should throw NotFoundException when appointment not found', async () => {
    const repo = buildAppointmentRepo();
    repo.findById.mockResolvedValue(null);
    const handler = new GetMedicalOrdersHandler(repo);
    await expect(handler.execute(new GetMedicalOrdersQuery('ghost'))).rejects.toThrow(NotFoundException);
  });

  it('ListAppointmentsQuery - should cap limit at 100', () => {
    const q = new ListAppointmentsQuery(1, 999);
    expect(q.limit).toBe(100);
  });

  it('FindAppointmentsByPatientQuery - should enforce minimum page of 1', () => {
    const q = new FindAppointmentsByPatientQuery('123', 0, 10);
    expect(q.page).toBe(1);
  });

  it('FindAppointmentsByDateQuery - should cap limit at 100', () => {
    const q = new FindAppointmentsByDateQuery(new Date(), 1, 200);
    expect(q.limit).toBe(100);
  });

  it('DeleteAppointmentHandler - should delete existing appointment', async () => {
    const repo = buildAppointmentRepo();
    repo.findById.mockResolvedValue(mockAppointment());
    const handler = new DeleteAppointmentHandler(repo);
    await handler.execute(new DeleteAppointmentCommand('appt-uuid-1'));
    expect(repo.delete).toHaveBeenCalledWith('appt-uuid-1');
  });

  it('DeleteAppointmentHandler - should throw NotFoundException', async () => {
    const repo = buildAppointmentRepo();
    repo.findById.mockResolvedValue(null);
    const handler = new DeleteAppointmentHandler(repo);
    await expect(handler.execute(new DeleteAppointmentCommand('ghost'))).rejects.toThrow(NotFoundException);
  });
});
