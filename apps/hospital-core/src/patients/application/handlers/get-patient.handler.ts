import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { GetPatientByIdQuery, GetPatientByIdNumberQuery, ListPatientsQuery } from '../queries/get-patient.query';
import { IPatientRepository, PATIENT_REPOSITORY } from '../../domain/repositories/patient.repository.interface';
import { Patient } from '../../domain/entities/patient.entity';
import { PaginatedResult } from '@app/shared/interfaces/pagination.interface';
import { NotFoundException } from '@app/shared/exceptions/not-found.exception';

@QueryHandler(GetPatientByIdQuery)
export class GetPatientByIdHandler implements IQueryHandler<GetPatientByIdQuery> {
  constructor(@Inject(PATIENT_REPOSITORY) private readonly repo: IPatientRepository) {}
  async execute(query: GetPatientByIdQuery): Promise<Patient> {
    const patient = await this.repo.findById(query.id);
    if (!patient) throw new NotFoundException('Patient', query.id);
    return patient;
  }
}

@QueryHandler(GetPatientByIdNumberQuery)
export class GetPatientByIdNumberHandler implements IQueryHandler<GetPatientByIdNumberQuery> {
  constructor(@Inject(PATIENT_REPOSITORY) private readonly repo: IPatientRepository) {}
  async execute(query: GetPatientByIdNumberQuery): Promise<Patient> {
    const patient = await this.repo.findByIdNumber(query.idNumber);
    if (!patient) throw new NotFoundException('Patient', query.idNumber);
    return patient;
  }
}

@QueryHandler(ListPatientsQuery)
export class ListPatientsHandler implements IQueryHandler<ListPatientsQuery> {
  constructor(@Inject(PATIENT_REPOSITORY) private readonly repo: IPatientRepository) {}
  async execute(query: ListPatientsQuery): Promise<PaginatedResult<Patient>> {
    return this.repo.findAll({ page: query.page, limit: query.limit });
  }
}
