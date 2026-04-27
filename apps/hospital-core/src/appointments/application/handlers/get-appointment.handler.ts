import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { GetAppointmentByIdQuery, ListAppointmentsQuery, FindAppointmentsByPatientQuery, FindAppointmentsByDateQuery, GetMedicalOrdersQuery, FindMyAppointmentsQuery } from '../queries/get-appointment.query';
import { IAppointmentRepository, APPOINTMENT_REPOSITORY } from '../../domain/repositories/appointment.repository.interface';
import { Appointment } from '../../domain/entities/appointment.entity';
import { MedicalOrder } from '../../domain/entities/medical-order.entity';
import { PaginatedResult } from '@app/shared/interfaces/pagination.interface';
import { NotFoundException } from '@app/shared/exceptions/not-found.exception';

@QueryHandler(GetAppointmentByIdQuery)
export class GetAppointmentByIdHandler implements IQueryHandler<GetAppointmentByIdQuery> {
  constructor(@Inject(APPOINTMENT_REPOSITORY) private readonly repo: IAppointmentRepository) {}
  async execute(q: GetAppointmentByIdQuery): Promise<Appointment> {
    const a = await this.repo.findById(q.id);
    if (!a) throw new NotFoundException('Appointment', q.id);
    return a;
  }
}

@QueryHandler(ListAppointmentsQuery)
export class ListAppointmentsHandler implements IQueryHandler<ListAppointmentsQuery> {
  constructor(@Inject(APPOINTMENT_REPOSITORY) private readonly repo: IAppointmentRepository) {}
  async execute(q: ListAppointmentsQuery): Promise<PaginatedResult<Appointment>> {
    return this.repo.findAll({ page: q.page, limit: q.limit });
  }
}

@QueryHandler(FindAppointmentsByPatientQuery)
export class FindAppointmentsByPatientHandler implements IQueryHandler<FindAppointmentsByPatientQuery> {
  constructor(@Inject(APPOINTMENT_REPOSITORY) private readonly repo: IAppointmentRepository) {}
  async execute(q: FindAppointmentsByPatientQuery): Promise<PaginatedResult<Appointment>> {
    return this.repo.findByPatientIdNumber(q.patientIdNumber, { page: q.page, limit: q.limit });
  }
}

@QueryHandler(FindAppointmentsByDateQuery)
export class FindAppointmentsByDateHandler implements IQueryHandler<FindAppointmentsByDateQuery> {
  constructor(@Inject(APPOINTMENT_REPOSITORY) private readonly repo: IAppointmentRepository) {}
  async execute(q: FindAppointmentsByDateQuery): Promise<PaginatedResult<Appointment>> {
    return this.repo.findByDate(q.date, { page: q.page, limit: q.limit });
  }
}

@QueryHandler(GetMedicalOrdersQuery)
export class GetMedicalOrdersHandler implements IQueryHandler<GetMedicalOrdersQuery> {
  constructor(@Inject(APPOINTMENT_REPOSITORY) private readonly repo: IAppointmentRepository) {}
  async execute(q: GetMedicalOrdersQuery): Promise<MedicalOrder[]> {
    const appt = await this.repo.findById(q.appointmentId);
    if (!appt) throw new NotFoundException('Appointment', q.appointmentId);
    return this.repo.findOrdersByAppointment(q.appointmentId);
  }
}

@QueryHandler(FindMyAppointmentsQuery)
export class FindMyAppointmentsHandler implements IQueryHandler<FindMyAppointmentsQuery> {
  constructor(@Inject(APPOINTMENT_REPOSITORY) private readonly repo: IAppointmentRepository) {}
  async execute(q: FindMyAppointmentsQuery): Promise<PaginatedResult<Appointment>> {
    return this.repo.findByDoctorEmail(q.doctorEmail, { page: q.page, limit: q.limit });
  }
}
