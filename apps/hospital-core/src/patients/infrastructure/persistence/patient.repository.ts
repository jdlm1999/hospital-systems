import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PatientOrmEntity } from './patient.orm-entity';
import { IPatientRepository } from '../../domain/repositories/patient.repository.interface';
import { Patient, PatientProps } from '../../domain/entities/patient.entity';
import { IdNumber } from '../../domain/value-objects/id-number.value-object';
import { Email } from '../../domain/value-objects/email.value-object';
import { PaginatedResult, PaginationOptions } from '@app/shared/interfaces/pagination.interface';

@Injectable()
export class PatientRepository implements IPatientRepository {
  constructor(
    @InjectRepository(PatientOrmEntity)
    private readonly ormRepo: Repository<PatientOrmEntity>,
  ) {}

  async findById(id: string): Promise<Patient | null> {
    const e = await this.ormRepo.findOne({ where: { id } });
    return e ? this.toDomain(e) : null;
  }

  async findByIdNumber(idNumber: string): Promise<Patient | null> {
    const e = await this.ormRepo.findOne({ where: { idNumber } });
    return e ? this.toDomain(e) : null;
  }

  async findAll(pagination: PaginationOptions): Promise<PaginatedResult<Patient>> {
    const { page, limit } = pagination;
    const [entities, total] = await this.ormRepo.findAndCount({
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC' },
    });
    return {
      data: entities.map((e) => this.toDomain(e)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async save(patient: Patient): Promise<Patient> {
    const saved = await this.ormRepo.save(this.toOrm(patient));
    return this.toDomain(saved);
  }

  async update(patient: Patient): Promise<Patient> {
    await this.ormRepo.update(patient.id, {
      firstName: patient.firstName,
      lastName: patient.lastName,
      email: patient.email.toString(),
      phone: patient.phone,
      address: patient.address,
      city: patient.city,
    });
    return this.findById(patient.id);
  }

  async delete(id: string): Promise<void> {
    await this.ormRepo.delete(id);
  }

  async existsByIdNumber(idNumber: string): Promise<boolean> {
    return (await this.ormRepo.count({ where: { idNumber } })) > 0;
  }

  async existsByEmail(email: string): Promise<boolean> {
    return (await this.ormRepo.count({ where: { email: email.toLowerCase() } })) > 0;
  }

  private toDomain(e: PatientOrmEntity): Patient {
    const props: PatientProps = {
      id: e.id,
      idNumber: new IdNumber(e.idNumber),
      firstName: e.firstName,
      lastName: e.lastName,
      email: new Email(e.email),
      phone: e.phone,
      address: e.address,
      city: e.city,
      createdAt: e.createdAt,
      updatedAt: e.updatedAt,
    };
    return Patient.reconstitute(props);
  }

  private toOrm(p: Patient): PatientOrmEntity {
    const e = new PatientOrmEntity();
    e.id = p.id;
    e.idNumber = p.idNumber.toString();
    e.firstName = p.firstName;
    e.lastName = p.lastName;
    e.email = p.email.toString();
    e.phone = p.phone;
    e.address = p.address;
    e.city = p.city;
    return e;
  }
}
