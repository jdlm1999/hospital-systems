import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Not, Repository } from 'typeorm';
import { AppointmentOrmEntity } from './appointment.orm-entity';
import { MedicalOrderOrmEntity } from './medical-order.orm-entity';
import { IAppointmentRepository } from '../../domain/repositories/appointment.repository.interface';
import { Appointment, AppointmentProps, AppointmentStatus } from '../../domain/entities/appointment.entity';
import { MedicalOrder, MedicalOrderProps } from '../../domain/entities/medical-order.entity';
import { PaginatedResult, PaginationOptions } from '@app/shared/interfaces/pagination.interface';
import { ConflictException } from '@app/shared/exceptions/conflict.exception';
import { PatientOrmEntity } from '../../../patients/infrastructure/persistence/patient.orm-entity';

@Injectable()
export class AppointmentRepository implements IAppointmentRepository {
  constructor(
    @InjectRepository(AppointmentOrmEntity)
    private readonly apptOrm: Repository<AppointmentOrmEntity>,
    @InjectRepository(MedicalOrderOrmEntity)
    private readonly orderOrm: Repository<MedicalOrderOrmEntity>,
  ) {}

  async findById(id: string): Promise<Appointment | null> {
    const e = await this.apptOrm.findOne({ where: { id } });
    return e ? this.toDomain(e) : null;
  }

  async findByPatientIdNumber(idNumber: string, pagination: PaginationOptions): Promise<PaginatedResult<Appointment>> {
    const { page, limit } = pagination;
    const [entities, total] = await this.apptOrm
      .createQueryBuilder('appt')
      .innerJoin('appt.patient', 'p')
      .where('p.id_number = :idNumber', { idNumber })
      .skip((page - 1) * limit)
      .take(limit)
      .orderBy('appt.appointment_date', 'DESC')
      .getManyAndCount();
    return { data: entities.map(this.toDomain), total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async findByDoctorEmail(email: string, pagination: PaginationOptions): Promise<PaginatedResult<Appointment>> {
    const { page, limit } = pagination;
    // Avoid innerJoin + orderBy + getManyAndCount() — TypeORM bug in
    // createOrderByCombinedWithSelectExpression loses join alias metadata.
    // Use a subquery in WHERE instead; query is still fully parameterized.
    const [entities, total] = await this.apptOrm
      .createQueryBuilder('appt')
      .where('appt.doctorId IN (SELECT id FROM doctors WHERE email = :email)', { email })
      .skip((page - 1) * limit)
      .take(limit)
      .orderBy('appt.appointmentDate', 'DESC')
      .getManyAndCount();
    return { data: entities.map(this.toDomain), total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async findByDate(date: Date, pagination: PaginationOptions): Promise<PaginatedResult<Appointment>> {
    const { page, limit } = pagination;
    const start = new Date(date); start.setHours(0, 0, 0, 0);
    const end = new Date(date); end.setHours(23, 59, 59, 999);
    const [entities, total] = await this.apptOrm
      .createQueryBuilder('appt')
      .where('appt.appointment_date BETWEEN :start AND :end', { start, end })
      .skip((page - 1) * limit).take(limit)
      .getManyAndCount();
    return { data: entities.map(this.toDomain), total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async findAll(pagination: PaginationOptions): Promise<PaginatedResult<Appointment>> {
    const { page, limit } = pagination;
    const [entities, total] = await this.apptOrm.findAndCount({
      skip: (page - 1) * limit, take: limit, order: { appointmentDate: 'DESC' },
    });
    return { data: entities.map(this.toDomain), total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async createWithLock(appointment: Appointment, dataSource: DataSource): Promise<Appointment> {
    return dataSource.transaction(async (manager) => {
      // Pessimistic write lock on the doctor row — blocks concurrent transactions
      await manager.findOne(AppointmentOrmEntity, {
        where: { doctorId: appointment.doctorId },
        lock: { mode: 'pessimistic_write' },
      });

      // Check for existing appointment at same time
      const conflict = await manager.findOne(AppointmentOrmEntity, {
        where: {
          doctorId: appointment.doctorId,
          appointmentDate: appointment.appointmentDate,
          status: Not(AppointmentStatus.NO_ASISTIO),
        },
      });

      if (conflict) {
        throw new ConflictException(
          `Doctor already has an appointment at ${appointment.appointmentDate.toISOString()}`,
        );
      }

      const entity = this.toOrm(appointment);
      const saved = await manager.save(AppointmentOrmEntity, entity);
      return this.toDomain(saved);
    });
  }

  async updateStatus(id: string, status: AppointmentStatus): Promise<Appointment> {
    await this.apptOrm.update(id, { status, statusUpdatedAt: new Date() });
    return this.findById(id);
  }

  async save(appointment: Appointment): Promise<Appointment> {
    const saved = await this.apptOrm.save(this.toOrm(appointment));
    return this.toDomain(saved);
  }

  async delete(id: string): Promise<void> {
    await this.apptOrm.delete(id);
  }

  async addMedicalOrder(order: MedicalOrder): Promise<MedicalOrder> {
    const entity = new MedicalOrderOrmEntity();
    entity.id = order.id;
    entity.appointmentId = order.appointmentId;
    entity.description = order.description;
    entity.expiryDate = order.expiryDate;
    entity.specialty = order.specialty;
    const saved = await this.orderOrm.save(entity);
    return this.toOrderDomain(saved);
  }

  async findOrdersByAppointment(appointmentId: string): Promise<MedicalOrder[]> {
    const orders = await this.orderOrm.find({ where: { appointmentId } });
    return orders.map(this.toOrderDomain);
  }

  private toDomain = (e: AppointmentOrmEntity): Appointment => {
    const props: AppointmentProps = {
      id: e.id, patientId: e.patientId, doctorId: e.doctorId,
      appointmentDate: e.appointmentDate, status: e.status,
      statusUpdatedAt: e.statusUpdatedAt, createdAt: e.createdAt, updatedAt: e.updatedAt,
    };
    return Appointment.reconstitute(props);
  };

  private toOrm(a: Appointment): AppointmentOrmEntity {
    const e = new AppointmentOrmEntity();
    e.id = a.id; e.patientId = a.patientId; e.doctorId = a.doctorId;
    e.appointmentDate = a.appointmentDate; e.status = a.status;
    e.statusUpdatedAt = a.statusUpdatedAt;
    return e;
  }

  private toOrderDomain = (e: MedicalOrderOrmEntity): MedicalOrder => {
    const props: MedicalOrderProps = {
      id: e.id, appointmentId: e.appointmentId, description: e.description,
      expiryDate: e.expiryDate, specialty: e.specialty, createdAt: e.createdAt,
    };
    return MedicalOrder.reconstitute(props);
  };
}
