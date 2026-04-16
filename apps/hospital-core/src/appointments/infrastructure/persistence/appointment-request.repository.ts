import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppointmentRequestOrmEntity } from './appointment-request.orm-entity';
import { IAppointmentRequestRepository } from '../../domain/repositories/appointment-request.repository.interface';
import { AppointmentRequest, AppointmentRequestProps, AppointmentRequestStatus } from '../../domain/entities/appointment-request.entity';

@Injectable()
export class AppointmentRequestRepository implements IAppointmentRequestRepository {
  constructor(
    @InjectRepository(AppointmentRequestOrmEntity)
    private readonly orm: Repository<AppointmentRequestOrmEntity>,
  ) {}

  async save(request: AppointmentRequest): Promise<AppointmentRequest> {
    const saved = await this.orm.save(this.toOrm(request));
    return this.toDomain(saved);
  }

  async findById(id: string): Promise<AppointmentRequest | null> {
    const e = await this.orm.findOne({ where: { id } });
    return e ? this.toDomain(e) : null;
  }

  async update(request: AppointmentRequest): Promise<AppointmentRequest> {
    await this.orm.update(request.id, {
      status: request.status,
      appointmentId: request.appointmentId,
      failureReason: request.failureReason,
      processedAt: request.processedAt,
    });
    return this.findById(request.id);
  }

  private toDomain(e: AppointmentRequestOrmEntity): AppointmentRequest {
    const props: AppointmentRequestProps = {
      id: e.id,
      patientIdNumber: e.patientIdNumber,
      doctorIdNumber: e.doctorIdNumber,
      appointmentDate: e.appointmentDate,
      status: e.status,
      appointmentId: e.appointmentId,
      failureReason: e.failureReason,
      requestedBy: e.requestedBy,
      requestedByRole: e.requestedByRole,
      createdAt: e.createdAt,
      processedAt: e.processedAt,
    };
    return AppointmentRequest.reconstitute(props);
  }

  private toOrm(r: AppointmentRequest): AppointmentRequestOrmEntity {
    const e = new AppointmentRequestOrmEntity();
    e.id = r.id;
    e.patientIdNumber = r.patientIdNumber;
    e.doctorIdNumber = r.doctorIdNumber;
    e.appointmentDate = r.appointmentDate;
    e.status = r.status;
    e.appointmentId = r.appointmentId;
    e.failureReason = r.failureReason;
    e.requestedBy = r.requestedBy;
    e.requestedByRole = r.requestedByRole;
    e.processedAt = r.processedAt;
    return e;
  }
}
