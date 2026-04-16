import { Test, TestingModule } from '@nestjs/testing';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { PatientsController } from './patients.controller';
import { CreatePatientDto } from './dto/create-patient.dto';
import { UpdatePatientDto } from './dto/update-patient.dto';

describe('PatientsController', () => {
  let controller: PatientsController;
  let commandBus: jest.Mocked<CommandBus>;
  let queryBus: jest.Mocked<QueryBus>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PatientsController],
      providers: [
        { provide: CommandBus, useValue: { execute: jest.fn() } },
        { provide: QueryBus, useValue: { execute: jest.fn() } },
      ],
    }).compile();

    controller = module.get(PatientsController);
    commandBus = module.get(CommandBus);
    queryBus = module.get(QueryBus);
  });

  const dto: CreatePatientDto = {
    idNumber: '12345678', firstName: 'John', lastName: 'Doe',
    email: 'john@test.com', phone: '3001234567', address: 'Calle 1', city: 'Bogotá',
  };

  it('should call commandBus.execute on create', async () => {
    commandBus.execute.mockResolvedValue({ id: 'uuid-1', ...dto });
    const result = await controller.create(dto);
    expect(commandBus.execute).toHaveBeenCalledTimes(1);
    expect(result).toHaveProperty('id');
  });

  it('should call queryBus.execute on findAll with defaults', async () => {
    queryBus.execute.mockResolvedValue({ data: [], total: 0, page: 1, limit: 10, totalPages: 0 });
    await controller.findAll(1, 10);
    expect(queryBus.execute).toHaveBeenCalledTimes(1);
  });

  it('should use default pagination values when args are undefined', async () => {
    queryBus.execute.mockResolvedValue({ data: [], total: 0, page: 1, limit: 10, totalPages: 0 });
    await controller.findAll(undefined as any, undefined as any);
    expect(queryBus.execute).toHaveBeenCalledTimes(1);
  });

  it('should call queryBus on findOne', async () => {
    queryBus.execute.mockResolvedValue({ id: 'uuid-1' });
    await controller.findOne('uuid-1');
    expect(queryBus.execute).toHaveBeenCalledWith(expect.objectContaining({ id: 'uuid-1' }));
  });

  it('should call queryBus on findByIdNumber', async () => {
    queryBus.execute.mockResolvedValue({ id: 'uuid-1' });
    await controller.findByIdNumber('12345678');
    expect(queryBus.execute).toHaveBeenCalledWith(expect.objectContaining({ idNumber: '12345678' }));
  });

  it('should call commandBus on update', async () => {
    const updateDto: UpdatePatientDto = { firstName: 'Jane' };
    commandBus.execute.mockResolvedValue({ id: 'uuid-1', firstName: 'Jane' });
    await controller.update('uuid-1', updateDto);
    expect(commandBus.execute).toHaveBeenCalledTimes(1);
  });

  it('should call commandBus on remove', async () => {
    commandBus.execute.mockResolvedValue(undefined);
    await controller.remove('uuid-1');
    expect(commandBus.execute).toHaveBeenCalledWith(expect.objectContaining({ id: 'uuid-1' }));
  });

  it('ListPatientsQuery - should use defaults when no args provided', () => {
    const { ListPatientsQuery } = require('../../application/queries/get-patient.query');
    const q = new ListPatientsQuery();
    expect(q.page).toBe(1);
    expect(q.limit).toBe(10);
  });

  it('ListPatientsQuery - should cap limit at 100', () => {
    const { ListPatientsQuery } = require('../../application/queries/get-patient.query');
    const q = new ListPatientsQuery(1, 500);
    expect(q.limit).toBe(100);
  });

  it('ListPatientsQuery - should enforce minimum page of 1', () => {
    const { ListPatientsQuery } = require('../../application/queries/get-patient.query');
    const q = new ListPatientsQuery(0, 10);
    expect(q.page).toBe(1);
  });
});
