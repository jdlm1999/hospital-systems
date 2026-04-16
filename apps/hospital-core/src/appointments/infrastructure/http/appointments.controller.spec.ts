import { Test, TestingModule } from '@nestjs/testing';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { AppointmentsController } from './appointments.controller';
import { AppointmentStatus } from '../../domain/entities/appointment.entity';
import { AppointmentRequestStatus } from '../../domain/entities/appointment-request.entity';
import { RequestAppointmentCommand } from '../../application/commands/request-appointment.command';
import { GetAppointmentRequestQuery } from '../../application/queries/get-appointment-request.query';
import { JwtPayload } from '@app/shared/decorators/current-user.decorator';

const mockUser: JwtPayload = { sub: 'doctor-uuid-1', email: 'doc@hospital.com', role: 'DOCTOR' };

describe('AppointmentsController', () => {
  let controller: AppointmentsController;
  let commandBus: jest.Mocked<CommandBus>;
  let queryBus: jest.Mocked<QueryBus>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AppointmentsController],
      providers: [
        { provide: CommandBus, useValue: { execute: jest.fn() } },
        { provide: QueryBus, useValue: { execute: jest.fn() } },
      ],
    }).compile();
    controller = module.get(AppointmentsController);
    commandBus = module.get(CommandBus);
    queryBus = module.get(QueryBus);
  });

  it('should call commandBus with RequestAppointmentCommand on create', async () => {
    const mockRequest = { id: 'req-1', status: AppointmentRequestStatus.PENDING };
    commandBus.execute.mockResolvedValue(mockRequest);
    const dto = { patientIdNumber: '123', doctorIdNumber: '456', appointmentDate: '2026-05-01T10:00:00Z' };
    const result = await controller.create(dto as any, mockUser);
    expect(commandBus.execute).toHaveBeenCalledTimes(1);
    expect(commandBus.execute).toHaveBeenCalledWith(expect.any(RequestAppointmentCommand));
    expect(result.status).toBe(AppointmentRequestStatus.PENDING);
  });

  it('should include user.sub and user.role in RequestAppointmentCommand', async () => {
    commandBus.execute.mockResolvedValue({ id: 'req-2', status: AppointmentRequestStatus.PENDING });
    const dto = { patientIdNumber: '111', doctorIdNumber: '999', appointmentDate: '2026-06-01T08:00:00Z' };
    await controller.create(dto as any, mockUser);
    const cmd = commandBus.execute.mock.calls[0][0] as RequestAppointmentCommand;
    expect(cmd.requestedBy).toBe('doctor-uuid-1');
    expect(cmd.requestedByRole).toBe('DOCTOR');
  });

  it('should call queryBus on getRequest and return AppointmentRequest', async () => {
    const mockRequest = { id: 'req-uuid-1', status: AppointmentRequestStatus.PENDING };
    queryBus.execute.mockResolvedValue(mockRequest);
    const result = await controller.getRequest('req-uuid-1');
    expect(queryBus.execute).toHaveBeenCalledWith(expect.any(GetAppointmentRequestQuery));
    expect(queryBus.execute).toHaveBeenCalledWith(expect.objectContaining({ requestId: 'req-uuid-1' }));
    expect(result.id).toBe('req-uuid-1');
  });

  it('should call queryBus on findAll', async () => {
    queryBus.execute.mockResolvedValue({ data: [], total: 0 });
    await controller.findAll(1, 10);
    expect(queryBus.execute).toHaveBeenCalledTimes(1);
  });

  it('should use default values when findAll is called without pagination args', async () => {
    queryBus.execute.mockResolvedValue({ data: [], total: 0 });
    await controller.findAll(undefined as any, undefined as any);
    expect(queryBus.execute).toHaveBeenCalledTimes(1);
  });

  it('should call queryBus on findByPatient', async () => {
    queryBus.execute.mockResolvedValue({ data: [], total: 0 });
    await controller.findByPatient('12345678', 1, 10);
    expect(queryBus.execute).toHaveBeenCalledWith(
      expect.objectContaining({ patientIdNumber: '12345678' }),
    );
  });

  it('should use default pagination for findByPatient', async () => {
    queryBus.execute.mockResolvedValue({ data: [], total: 0 });
    await controller.findByPatient('12345678', undefined as any, undefined as any);
    expect(queryBus.execute).toHaveBeenCalledTimes(1);
  });

  it('should call queryBus on findByDate', async () => {
    queryBus.execute.mockResolvedValue({ data: [], total: 0 });
    await controller.findByDate('2026-05-01', 1, 10);
    expect(queryBus.execute).toHaveBeenCalledWith(
      expect.objectContaining({ date: expect.any(Date) }),
    );
  });

  it('should use default pagination for findByDate', async () => {
    queryBus.execute.mockResolvedValue({ data: [], total: 0 });
    await controller.findByDate('2026-05-01', undefined as any, undefined as any);
    expect(queryBus.execute).toHaveBeenCalledTimes(1);
  });

  it('should call queryBus on findOne', async () => {
    queryBus.execute.mockResolvedValue({ id: 'appt-1' });
    await controller.findOne('appt-uuid-1');
    expect(queryBus.execute).toHaveBeenCalledWith(expect.objectContaining({ id: 'appt-uuid-1' }));
  });

  it('should pass requesting doctor sub to updateStatus command', async () => {
    commandBus.execute.mockResolvedValue({ status: AppointmentStatus.ASISTIO });
    await controller.updateStatus('appt-1', { status: AppointmentStatus.ASISTIO }, mockUser);
    expect(commandBus.execute).toHaveBeenCalledWith(
      expect.objectContaining({ requestingDoctorId: 'doctor-uuid-1', requestingUserRole: 'DOCTOR' }),
    );
  });

  it('should pass ADMIN role to updateStatus command', async () => {
    commandBus.execute.mockResolvedValue({ status: AppointmentStatus.NO_ASISTIO });
    const adminUser: JwtPayload = { sub: 'admin-uuid', email: 'admin@hospital.com', role: 'ADMIN' };
    await controller.updateStatus('appt-1', { status: AppointmentStatus.NO_ASISTIO }, adminUser);
    expect(commandBus.execute).toHaveBeenCalledWith(
      expect.objectContaining({ requestingUserRole: 'ADMIN' }),
    );
  });

  it('should pass requesting doctor sub to addMedicalOrder command', async () => {
    commandBus.execute.mockResolvedValue({ id: 'order-1' });
    const dto = { description: 'Rest', expiryDate: '2026-06-01', specialty: 'General' };
    await controller.addMedicalOrder('appt-1', dto as any, mockUser);
    expect(commandBus.execute).toHaveBeenCalledWith(
      expect.objectContaining({ requestingDoctorId: 'doctor-uuid-1', requestingUserRole: 'DOCTOR' }),
    );
  });

  it('should pass ADMIN role to addMedicalOrder command', async () => {
    commandBus.execute.mockResolvedValue({ id: 'order-2' });
    const adminUser: JwtPayload = { sub: 'admin-uuid', email: 'admin@hospital.com', role: 'ADMIN' };
    const dto = { description: 'Check-up', expiryDate: '2026-06-01', specialty: 'Cardiology' };
    await controller.addMedicalOrder('appt-1', dto as any, adminUser);
    expect(commandBus.execute).toHaveBeenCalledWith(
      expect.objectContaining({ requestingUserRole: 'ADMIN' }),
    );
  });

  it('should call queryBus on getMedicalOrders', async () => {
    queryBus.execute.mockResolvedValue([]);
    await controller.getMedicalOrders('appt-1');
    expect(queryBus.execute).toHaveBeenCalledWith(expect.objectContaining({ appointmentId: 'appt-1' }));
  });

  it('should call commandBus on remove', async () => {
    commandBus.execute.mockResolvedValue(undefined);
    await controller.remove('appt-1');
    expect(commandBus.execute).toHaveBeenCalledWith(expect.objectContaining({ id: 'appt-1' }));
  });
});
