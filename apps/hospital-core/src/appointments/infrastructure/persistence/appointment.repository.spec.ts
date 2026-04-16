import { AppointmentRepository } from './appointment.repository';
import { AppointmentOrmEntity } from './appointment.orm-entity';
import { MedicalOrderOrmEntity } from './medical-order.orm-entity';
import { Appointment, AppointmentStatus } from '../../domain/entities/appointment.entity';
import { MedicalOrder } from '../../domain/entities/medical-order.entity';
import { ConflictException } from '@app/shared/exceptions/conflict.exception';

const makeApptOrm = (): AppointmentOrmEntity => {
  const e = new AppointmentOrmEntity();
  e.id = 'appt-1'; e.patientId = 'patient-1'; e.doctorId = 'doctor-1';
  e.appointmentDate = new Date('2026-05-01T10:00:00Z');
  e.status = AppointmentStatus.PROGRAMADA; e.statusUpdatedAt = null;
  e.createdAt = new Date(); e.updatedAt = new Date();
  return e;
};

const makeAppt = () => Appointment.reconstitute({
  id: 'appt-1', patientId: 'patient-1', doctorId: 'doctor-1',
  appointmentDate: new Date('2026-05-01T10:00:00Z'),
  status: AppointmentStatus.PROGRAMADA, statusUpdatedAt: null,
  createdAt: new Date(), updatedAt: new Date(),
});

const makeOrderOrm = (): MedicalOrderOrmEntity => {
  const e = new MedicalOrderOrmEntity();
  e.id = 'order-1'; e.appointmentId = 'appt-1'; e.description = 'Rest';
  e.expiryDate = new Date('2026-06-01'); e.specialty = 'General'; e.createdAt = new Date();
  return e;
};

const mockApptOrm = () => ({
  findOne: jest.fn(), findAndCount: jest.fn(), save: jest.fn(),
  update: jest.fn(), delete: jest.fn(), createQueryBuilder: jest.fn(),
});
const mockOrderOrm = () => ({ save: jest.fn(), find: jest.fn() });

describe('AppointmentRepository', () => {
  let repo: AppointmentRepository;
  let apptOrm: ReturnType<typeof mockApptOrm>;
  let orderOrm: ReturnType<typeof mockOrderOrm>;

  beforeEach(() => {
    apptOrm = mockApptOrm();
    orderOrm = mockOrderOrm();
    repo = new AppointmentRepository(apptOrm as any, orderOrm as any);
  });

  it('should find appointment by id', async () => {
    apptOrm.findOne.mockResolvedValue(makeApptOrm());
    const result = await repo.findById('appt-1');
    expect(result).toBeInstanceOf(Appointment);
    expect(result.status).toBe(AppointmentStatus.PROGRAMADA);
  });

  it('should return null when appointment not found', async () => {
    apptOrm.findOne.mockResolvedValue(null);
    expect(await repo.findById('ghost')).toBeNull();
  });

  it('should return paginated appointments', async () => {
    apptOrm.findAndCount.mockResolvedValue([[makeApptOrm()], 1]);
    const result = await repo.findAll({ page: 1, limit: 10 });
    expect(result.data).toHaveLength(1);
    expect(result.totalPages).toBe(1);
  });

  it('should save an appointment', async () => {
    apptOrm.save.mockResolvedValue(makeApptOrm());
    const result = await repo.save(makeAppt());
    expect(result).toBeInstanceOf(Appointment);
  });

  it('should update appointment status', async () => {
    apptOrm.update.mockResolvedValue({ affected: 1 });
    apptOrm.findOne.mockResolvedValue({ ...makeApptOrm(), status: AppointmentStatus.ASISTIO });
    const result = await repo.updateStatus('appt-1', AppointmentStatus.ASISTIO);
    expect(result.status).toBe(AppointmentStatus.ASISTIO);
  });

  it('should delete an appointment', async () => {
    apptOrm.delete.mockResolvedValue({ affected: 1 });
    await repo.delete('appt-1');
    expect(apptOrm.delete).toHaveBeenCalledWith('appt-1');
  });

  it('should add a medical order', async () => {
    orderOrm.save.mockResolvedValue(makeOrderOrm());
    const order = MedicalOrder.create({ id: 'order-1', appointmentId: 'appt-1', description: 'Rest', expiryDate: new Date(), specialty: 'General' });
    const result = await repo.addMedicalOrder(order);
    expect(result).toBeInstanceOf(MedicalOrder);
  });

  it('should find orders by appointment', async () => {
    orderOrm.find.mockResolvedValue([makeOrderOrm()]);
    const result = await repo.findOrdersByAppointment('appt-1');
    expect(result).toHaveLength(1);
    expect(result[0]).toBeInstanceOf(MedicalOrder);
  });

  it('should create appointment with pessimistic lock — success path', async () => {
    const mockManager = {
      findOne: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(null),
      save: jest.fn().mockResolvedValue(makeApptOrm()),
    };
    const mockDataSource = {
      transaction: jest.fn().mockImplementation(async (cb) => cb(mockManager)),
    };
    const result = await repo.createWithLock(makeAppt(), mockDataSource as any);
    expect(result).toBeInstanceOf(Appointment);
  });

  it('should throw ConflictException when doctor has conflict — pessimistic lock', async () => {
    const mockManager = {
      findOne: jest.fn()
        .mockResolvedValueOnce(null)        // lock row - no existing lock
        .mockResolvedValueOnce(makeApptOrm()), // conflict found
      save: jest.fn(),
    };
    const mockDataSource = {
      transaction: jest.fn().mockImplementation(async (cb) => cb(mockManager)),
    };
    await expect(repo.createWithLock(makeAppt(), mockDataSource as any)).rejects.toThrow(ConflictException);
    expect(mockManager.save).not.toHaveBeenCalled();
  });

  it('should find appointments by patient id number', async () => {
    const qb: any = {
      innerJoin: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(), take: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(), getManyAndCount: jest.fn().mockResolvedValue([[makeApptOrm()], 1]),
    };
    apptOrm.createQueryBuilder.mockReturnValue(qb);
    const result = await repo.findByPatientIdNumber('12345678', { page: 1, limit: 10 });
    expect(result.data).toHaveLength(1);
  });

  it('should find appointments by date', async () => {
    const qb: any = {
      where: jest.fn().mockReturnThis(), skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(), getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    apptOrm.createQueryBuilder.mockReturnValue(qb);
    const result = await repo.findByDate(new Date('2026-05-01'), { page: 1, limit: 10 });
    expect(result.data).toHaveLength(0);
  });
});
