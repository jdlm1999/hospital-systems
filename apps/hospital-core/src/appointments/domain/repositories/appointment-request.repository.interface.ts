import { AppointmentRequest, AppointmentRequestStatus } from '../entities/appointment-request.entity';

export const APPOINTMENT_REQUEST_REPOSITORY = Symbol('IAppointmentRequestRepository');

export interface IAppointmentRequestRepository {
  save(request: AppointmentRequest): Promise<AppointmentRequest>;
  findById(id: string): Promise<AppointmentRequest | null>;
  update(request: AppointmentRequest): Promise<AppointmentRequest>;
}
