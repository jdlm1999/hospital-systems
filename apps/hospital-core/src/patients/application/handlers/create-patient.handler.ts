import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject, Logger, Optional } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { CreatePatientCommand } from '../commands/create-patient.command';
import { IPatientRepository, PATIENT_REPOSITORY } from '../../domain/repositories/patient.repository.interface';
import { Patient } from '../../domain/entities/patient.entity';
import { ConflictException } from '@app/shared/exceptions/conflict.exception';
import { IEventBus, EVENT_BUS } from '@app/shared/interfaces/event-bus.interface';
import { PatientRegisteredEvent } from '@app/shared/events/patient-registered.event';

@CommandHandler(CreatePatientCommand)
export class CreatePatientHandler implements ICommandHandler<CreatePatientCommand> {
  private readonly logger = new Logger(CreatePatientHandler.name);

  constructor(
    @Inject(PATIENT_REPOSITORY) private readonly repo: IPatientRepository,
    @Optional() @Inject(EVENT_BUS) private readonly eventBus?: IEventBus,
  ) {}

  async execute(command: CreatePatientCommand): Promise<Patient> {
    // Idempotency: if patient with same ID number exists, verify email matches
    const existsByIdNumber = await this.repo.existsByIdNumber(command.idNumber);
    if (existsByIdNumber) {
      const existing = await this.repo.findByIdNumber(command.idNumber);
      if (existing.email.toString() !== command.email.toLowerCase().trim()) {
        throw new ConflictException(`ID number '${command.idNumber}' is already registered with a different email`);
      }
      return existing;
    }

    // Email uniqueness across different patients
    const existsByEmail = await this.repo.existsByEmail(command.email);
    if (existsByEmail) {
      throw new ConflictException(`Email '${command.email}' is already registered`);
    }

    // Domain entity creation validates value objects internally
    const patient = Patient.create({
      id: uuidv4(),
      idNumber: command.idNumber,
      firstName: command.firstName,
      lastName: command.lastName,
      email: command.email,
      phone: command.phone,
      address: command.address,
      city: command.city,
    });

    const saved = await this.repo.save(patient);

    // Fire-and-forget: publish event after successful persistence
    if (this.eventBus) {
      this.eventBus
        .publish(new PatientRegisteredEvent(saved.id, command.idNumber, command.email))
        .catch((err) => this.logger.error('Failed to publish PatientRegisteredEvent', err?.message));
    }

    return saved;
  }
}
