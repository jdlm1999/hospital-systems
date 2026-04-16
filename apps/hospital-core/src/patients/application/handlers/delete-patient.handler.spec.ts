import { DeletePatientHandler } from './delete-patient.handler';
import { DeletePatientCommand } from '../commands/delete-patient.command';
import { IPatientRepository } from '../../domain/repositories/patient.repository.interface';
import { NotFoundException } from '@app/shared/exceptions/not-found.exception';

describe('DeletePatientHandler', () => {
  let handler: DeletePatientHandler;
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
    handler = new DeletePatientHandler(repo);
  });

  it('should delete existing patient', async () => {
    repo.findById.mockResolvedValue({ id: 'uuid-1' } as any);
    await handler.execute(new DeletePatientCommand('uuid-1'));
    expect(repo.delete).toHaveBeenCalledWith('uuid-1');
  });

  it('should throw NotFoundException when patient does not exist', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(handler.execute(new DeletePatientCommand('ghost'))).rejects.toThrow(NotFoundException);
    expect(repo.delete).not.toHaveBeenCalled();
  });
});
