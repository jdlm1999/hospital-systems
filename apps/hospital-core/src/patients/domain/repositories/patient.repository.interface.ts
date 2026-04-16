import { Patient } from '../entities/patient.entity';
import { PaginatedResult, PaginationOptions } from '@app/shared/interfaces/pagination.interface';

export const PATIENT_REPOSITORY = Symbol('IPatientRepository');

export interface IPatientRepository {
  findById(id: string): Promise<Patient | null>;
  findByIdNumber(idNumber: string): Promise<Patient | null>;
  findAll(pagination: PaginationOptions): Promise<PaginatedResult<Patient>>;
  save(patient: Patient): Promise<Patient>;
  update(patient: Patient): Promise<Patient>;
  delete(id: string): Promise<void>;
  existsByIdNumber(idNumber: string): Promise<boolean>;
  existsByEmail(email: string): Promise<boolean>;
}
