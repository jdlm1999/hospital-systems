import { Appointment, AppointmentStatus } from '../entities/appointment.entity';
import { MedicalOrder } from '../entities/medical-order.entity';
import { PaginatedResult, PaginationOptions } from '@app/shared/interfaces/pagination.interface';
import { DataSource } from 'typeorm';

export const APPOINTMENT_REPOSITORY = Symbol('IAppointmentRepository');

export interface IAppointmentRepository {
  findById(id: string): Promise<Appointment | null>;
  findByPatientIdNumber(idNumber: string, pagination: PaginationOptions): Promise<PaginatedResult<Appointment>>;
  findByDoctorEmail(email: string, pagination: PaginationOptions): Promise<PaginatedResult<Appointment>>;
  findByDate(date: Date, pagination: PaginationOptions): Promise<PaginatedResult<Appointment>>;
  findAll(pagination: PaginationOptions): Promise<PaginatedResult<Appointment>>;
  // Pessimistic lock — must be called inside a transaction
  createWithLock(appointment: Appointment, dataSource: DataSource): Promise<Appointment>;
  updateStatus(id: string, status: AppointmentStatus): Promise<Appointment>;
  save(appointment: Appointment): Promise<Appointment>;
  delete(id: string): Promise<void>;
  // Medical orders
  addMedicalOrder(order: MedicalOrder): Promise<MedicalOrder>;
  findOrdersByAppointment(appointmentId: string): Promise<MedicalOrder[]>;
}
