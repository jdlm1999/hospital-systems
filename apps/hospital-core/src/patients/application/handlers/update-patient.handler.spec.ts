import { UpdatePatientHandler } from './update-patient.handler';
import { UpdatePatientCommand } from '../commands/update-patient.command';
import { IPatientRepository } from '../../domain/repositories/patient.repository.interface';
import { NotFoundException } from '@app/shared/exceptions/not-found.exception';
import { Patient } from '../../domain/entities/patient.entity';

const mockPatient = () => Patient.create({
  id: 'uuid-1',
  idNumber: '12345678',
  firstName: 'John',
  lastName: 'Doe',
  email: 'john@email.com',
  phone: '3001234567',
  address: 'Calle 1',
  city: 'Bogotá',
});

describe('UpdatePatientHandler', () => {
  let handler: UpdatePatientHandler;
  let repo: jest.Mocked<IPatientRepository>;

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
    handler = new UpdatePatientHandler(repo);
  });

  it('should update patient fields and return updated patient', async () => {
    const patient = mockPatient();
    repo.findById.mockResolvedValue(patient);
    repo.update.mockImplementation(async (p) => p);

    const command = new UpdatePatientCommand('uuid-1', 'Jane', undefined, undefined, undefined, 'New Address');
    const result = await handler.execute(command);

    expect(repo.findById).toHaveBeenCalledWith('uuid-1');
    expect(repo.update).toHaveBeenCalledTimes(1);
    expect(result.firstName).toBe('Jane');
    expect(result.address).toBe('New Address');
  });

  it('should throw NotFoundException when patient does not exist', async () => {
    repo.findById.mockResolvedValue(null);
    const command = new UpdatePatientCommand('ghost-id');

    await expect(handler.execute(command)).rejects.toThrow(NotFoundException);
    expect(repo.update).not.toHaveBeenCalled();
  });
});
