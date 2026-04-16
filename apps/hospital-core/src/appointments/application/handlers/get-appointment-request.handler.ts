import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { GetAppointmentRequestQuery } from '../queries/get-appointment-request.query';
import { IAppointmentRequestRepository, APPOINTMENT_REQUEST_REPOSITORY } from '../../domain/repositories/appointment-request.repository.interface';
import { AppointmentRequest } from '../../domain/entities/appointment-request.entity';
import { NotFoundException } from '@app/shared/exceptions/not-found.exception';

@QueryHandler(GetAppointmentRequestQuery)
export class GetAppointmentRequestHandler implements IQueryHandler<GetAppointmentRequestQuery> {
  constructor(
    @Inject(APPOINTMENT_REQUEST_REPOSITORY) private readonly requestRepo: IAppointmentRequestRepository,
  ) {}

  async execute(query: GetAppointmentRequestQuery): Promise<AppointmentRequest> {
    const request = await this.requestRepo.findById(query.requestId);
    if (!request) throw new NotFoundException('AppointmentRequest', query.requestId);
    return request;
  }
}
