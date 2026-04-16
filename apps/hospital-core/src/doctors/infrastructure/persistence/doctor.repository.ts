import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DoctorOrmEntity } from './doctor.orm-entity';
import { AppointmentOrmEntity } from '../../../appointments/infrastructure/persistence/appointment.orm-entity';
import { IDoctorRepository } from '../../domain/repositories/doctor.repository.interface';
import { Doctor, DoctorProps } from '../../domain/entities/doctor.entity';
import { IdNumber } from '../../../patients/domain/value-objects/id-number.value-object';
import { Email } from '../../../patients/domain/value-objects/email.value-object';
import { PaginatedResult, PaginationOptions } from '@app/shared/interfaces/pagination.interface';
import { AppointmentStatus } from '../../../appointments/domain/entities/appointment.entity';

@Injectable()
export class DoctorRepository implements IDoctorRepository {
  constructor(
    @InjectRepository(DoctorOrmEntity) private readonly ormRepo: Repository<DoctorOrmEntity>,
    @InjectRepository(AppointmentOrmEntity) private readonly apptRepo: Repository<AppointmentOrmEntity>,
  ) {}

  async findById(id: string): Promise<Doctor | null> {
    const e = await this.ormRepo.findOne({ where: { id } });
    return e ? this.toDomain(e) : null;
  }

  async findByIdNumber(idNumber: string): Promise<Doctor | null> {
    const e = await this.ormRepo.findOne({ where: { idNumber } });
    return e ? this.toDomain(e) : null;
  }

  async findAll(pagination: PaginationOptions): Promise<PaginatedResult<Doctor>> {
    const { page, limit } = pagination;
    const [entities, total] = await this.ormRepo.findAndCount({
      skip: (page - 1) * limit, take: limit, order: { createdAt: 'DESC' },
    });
    return { data: entities.map(this.toDomain), total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async findAvailableByDate(date: Date): Promise<Doctor[]> {
    const start = new Date(date); start.setHours(0, 0, 0, 0);
    const end = new Date(date); end.setHours(23, 59, 59, 999);

    // Doctors who have NO active appointment on that date
    const busyDoctorIds = await this.apptRepo
      .createQueryBuilder('a')
      .select('DISTINCT a.doctor_id', 'doctorId')
      .where('a.appointment_date BETWEEN :start AND :end', { start, end })
      .andWhere('a.status != :status', { status: AppointmentStatus.NO_ASISTIO })
      .getRawMany();

    const busyIds = busyDoctorIds.map((r) => r.doctorId);
    if (busyIds.length === 0) return (await this.ormRepo.find()).map(this.toDomain);

    return (await this.ormRepo
      .createQueryBuilder('d')
      .where('d.id NOT IN (:...busyIds)', { busyIds })
      .getMany()
    ).map(this.toDomain);
  }

  async save(doctor: Doctor): Promise<Doctor> {
    return this.toDomain(await this.ormRepo.save(this.toOrm(doctor)));
  }

  async update(doctor: Doctor): Promise<Doctor> {
    await this.ormRepo.update(doctor.id, {
      firstName: doctor.firstName, lastName: doctor.lastName,
      email: doctor.email.toString(), phone: doctor.phone,
      address: doctor.address, city: doctor.city, licenseNumber: doctor.licenseNumber,
    });
    return this.findById(doctor.id);
  }

  async delete(id: string): Promise<void> { await this.ormRepo.delete(id); }
  async existsByIdNumber(idNumber: string): Promise<boolean> { return (await this.ormRepo.count({ where: { idNumber } })) > 0; }
  async existsByEmail(email: string): Promise<boolean> { return (await this.ormRepo.count({ where: { email: email.toLowerCase() } })) > 0; }
  async existsByLicense(licenseNumber: string): Promise<boolean> { return (await this.ormRepo.count({ where: { licenseNumber } })) > 0; }

  private toDomain = (e: DoctorOrmEntity): Doctor => {
    const props: DoctorProps = {
      id: e.id, idNumber: new IdNumber(e.idNumber), firstName: e.firstName, lastName: e.lastName,
      email: new Email(e.email), phone: e.phone, address: e.address, city: e.city,
      licenseNumber: e.licenseNumber, hireDate: e.hireDate, createdAt: e.createdAt, updatedAt: e.updatedAt,
    };
    return Doctor.reconstitute(props);
  };

  private toOrm(d: Doctor): DoctorOrmEntity {
    const e = new DoctorOrmEntity();
    e.id = d.id; e.idNumber = d.idNumber.toString(); e.firstName = d.firstName;
    e.lastName = d.lastName; e.email = d.email.toString(); e.phone = d.phone;
    e.address = d.address; e.city = d.city; e.licenseNumber = d.licenseNumber; e.hireDate = d.hireDate;
    return e;
  }
}
