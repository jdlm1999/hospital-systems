import { Doctor } from '../entities/doctor.entity';
import { PaginatedResult, PaginationOptions } from '@app/shared/interfaces/pagination.interface';

export const DOCTOR_REPOSITORY = Symbol('IDoctorRepository');

export interface IDoctorRepository {
  findById(id: string): Promise<Doctor | null>;
  findByIdNumber(idNumber: string): Promise<Doctor | null>;
  findAll(pagination: PaginationOptions): Promise<PaginatedResult<Doctor>>;
  findAvailableByDate(date: Date): Promise<Doctor[]>;
  save(doctor: Doctor): Promise<Doctor>;
  update(doctor: Doctor): Promise<Doctor>;
  delete(id: string): Promise<void>;
  existsByIdNumber(idNumber: string): Promise<boolean>;
  existsByEmail(email: string): Promise<boolean>;
  existsByLicense(licenseNumber: string): Promise<boolean>;
}
