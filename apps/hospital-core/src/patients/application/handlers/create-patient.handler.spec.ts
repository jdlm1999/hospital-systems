import { CreatePatientHandler } from './create-patient.handler';
import { CreatePatientCommand } from '../commands/create-patient.command';
import { IPatientRepository } from '../../domain/repositories/patient.repository.interface';
import { ConflictException } from '@app/shared/exceptions/conflict.exception';
import { IEventBus } from '@app/shared/interfaces/event-bus.interface';
import { PatientRegisteredEvent } from '@app/shared/events/patient-registered.event';

const makeCommand = (overrides: Partial<CreatePatientCommand> = {}) =>
  new CreatePatientCommand(
    overrides.idNumber ?? '12345678',
    overrides.firstName ?? 'John',
    overrides.lastName ?? 'Doe',
    overrides.email ?? 'john.doe@email.com',
    overrides.phone ?? '3001234567',
    overrides.address ?? 'Calle 123',
    overrides.city ?? 'Bogotá',
  );

describe('CreatePatientHandler', () => {
  let handler: CreatePatientHandler;
  let repo: jest.Mocked<IPatientRepository>;
  let mockEventBus: jest.Mocked<IEventBus>;

  beforeEach(() => {
    repo = {
      findById: jest.fn(),
      findByIdNumber: jest.fn(),
      findAll: jest.fn(),
      save: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      existsByIdNumber: jest.fn(),
      existsByEmail: jest.fn(),
    };
    mockEventBus = { publish: jest.fn().mockResolvedValue(undefined) };
    handler = new CreatePatientHandler(repo, mockEventBus);
  });

  it('should create a patient and return it', async () => {
    repo.existsByIdNumber.mockResolvedValue(false);
    repo.existsByEmail.mockResolvedValue(false);
    repo.save.mockImplementation(async (p) => p);

    const result = await handler.execute(makeCommand());

    expect(repo.existsByIdNumber).toHaveBeenCalledWith('12345678');
    expect(repo.existsByEmail).toHaveBeenCalledWith('john.doe@email.com');
    expect(repo.save).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ firstName: 'John', lastName: 'Doe' });
  });

  it('should publish PatientRegisteredEvent after successfully saving a new patient', async () => {
    repo.existsByIdNumber.mockResolvedValue(false);
    repo.existsByEmail.mockResolvedValue(false);
    repo.save.mockImplementation(async (p) => p);

    await handler.execute(makeCommand());

    expect(mockEventBus.publish).toHaveBeenCalledTimes(1);
    const publishedEvent = mockEventBus.publish.mock.calls[0][0] as PatientRegisteredEvent;
    expect(publishedEvent).toBeInstanceOf(PatientRegisteredEvent);
    expect(publishedEvent.idNumber).toBe('12345678');
    expect(publishedEvent.email).toBe('john.doe@email.com');
    expect(publishedEvent.eventName).toBe('patient.registered');
  });

  it('should NOT publish event when patient already exists (idempotent path)', async () => {
    const existing = { id: 'existing-uuid', idNumber: { toString: () => '12345678' }, firstName: 'John' };
    repo.existsByIdNumber.mockResolvedValue(true);
    repo.findByIdNumber.mockResolvedValue(existing as any);

    await handler.execute(makeCommand());

    expect(mockEventBus.publish).not.toHaveBeenCalled();
  });

  it('should still return patient even if event bus publish fails (fire-and-forget resilience)', async () => {
    repo.existsByIdNumber.mockResolvedValue(false);
    repo.existsByEmail.mockResolvedValue(false);
    repo.save.mockImplementation(async (p) => p);
    mockEventBus.publish.mockRejectedValue(new Error('RabbitMQ unavailable'));

    const result = await handler.execute(makeCommand());

    expect(result).toMatchObject({ firstName: 'John' });
  });

  it('should be idempotent — return existing patient if idNumber already exists', async () => {
    const existing = { id: 'existing-uuid', idNumber: { toString: () => '12345678' }, firstName: 'John' };
    repo.existsByIdNumber.mockResolvedValue(true);
    repo.findByIdNumber.mockResolvedValue(existing as any);

    const result = await handler.execute(makeCommand());

    expect(repo.save).not.toHaveBeenCalled();
    expect(result).toBe(existing);
  });

  it('should throw ConflictException if email already taken by a different patient', async () => {
    repo.existsByIdNumber.mockResolvedValue(false);
    repo.existsByEmail.mockResolvedValue(true);

    await expect(handler.execute(makeCommand())).rejects.toThrow(ConflictException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('should throw ValidationException for invalid id number', async () => {
    await expect(handler.execute(makeCommand({ idNumber: 'abc123' }))).rejects.toThrow();
  });

  it('should throw ValidationException for invalid email', async () => {
    repo.existsByIdNumber.mockResolvedValue(false);
    await expect(handler.execute(makeCommand({ email: 'not-an-email' }))).rejects.toThrow();
  });
});
