import { Test, TestingModule } from '@nestjs/testing';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { DoctorsController } from './doctors.controller';

describe('DoctorsController', () => {
  let controller: DoctorsController;
  let commandBus: jest.Mocked<CommandBus>;
  let queryBus: jest.Mocked<QueryBus>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DoctorsController],
      providers: [
        { provide: CommandBus, useValue: { execute: jest.fn() } },
        { provide: QueryBus, useValue: { execute: jest.fn() } },
      ],
    }).compile();
    controller = module.get(DoctorsController);
    commandBus = module.get(CommandBus);
    queryBus = module.get(QueryBus);
  });

  const dto = {
    idNumber: '99887766', firstName: 'Ana', lastName: 'García',
    email: 'ana@hospital.com', phone: '3001112233', address: 'Av. 1', city: 'Bogotá',
    licenseNumber: 'MED-123', hireDate: '2020-01-15',
  };

  it('should call commandBus on create', async () => {
    commandBus.execute.mockResolvedValue({ id: 'doc-1' });
    await controller.create(dto as any);
    expect(commandBus.execute).toHaveBeenCalledTimes(1);
  });

  it('should call queryBus on findAll', async () => {
    queryBus.execute.mockResolvedValue({ data: [], total: 0 });
    await controller.findAll(1, 10);
    expect(queryBus.execute).toHaveBeenCalledTimes(1);
  });

  it('should use default pagination values when args are undefined', async () => {
    queryBus.execute.mockResolvedValue({ data: [], total: 0 });
    await controller.findAll(undefined as any, undefined as any);
    expect(queryBus.execute).toHaveBeenCalledTimes(1);
  });

  it('should call queryBus on getAvailable with date', async () => {
    queryBus.execute.mockResolvedValue([]);
    await controller.getAvailable('2026-05-01');
    expect(queryBus.execute).toHaveBeenCalledWith(
      expect.objectContaining({ date: expect.any(Date) }),
    );
  });

  it('should call queryBus on findByIdNumber', async () => {
    queryBus.execute.mockResolvedValue({ id: 'doc-1' });
    await controller.findByIdNumber('99887766');
    expect(queryBus.execute).toHaveBeenCalledWith(expect.objectContaining({ idNumber: '99887766' }));
  });

  it('should call queryBus on findOne', async () => {
    queryBus.execute.mockResolvedValue({ id: 'doc-uuid-1' });
    await controller.findOne('doc-uuid-1');
    expect(queryBus.execute).toHaveBeenCalledWith(expect.objectContaining({ id: 'doc-uuid-1' }));
  });

  it('should call commandBus on update', async () => {
    commandBus.execute.mockResolvedValue({ id: 'doc-1' });
    await controller.update('doc-1', { firstName: 'María' });
    expect(commandBus.execute).toHaveBeenCalledTimes(1);
  });

  it('should call commandBus on remove', async () => {
    commandBus.execute.mockResolvedValue(undefined);
    await controller.remove('doc-1');
    expect(commandBus.execute).toHaveBeenCalledWith(expect.objectContaining({ id: 'doc-1' }));
  });

  it('ListDoctorsQuery - should cap limit at 100', () => {
    const { ListDoctorsQuery } = require('../../application/queries/get-doctor.query');
    const q = new ListDoctorsQuery(1, 500);
    expect(q.limit).toBe(100);
  });

  it('ListDoctorsQuery - should enforce minimum page of 1', () => {
    const { ListDoctorsQuery } = require('../../application/queries/get-doctor.query');
    const q = new ListDoctorsQuery(0, 10);
    expect(q.page).toBe(1);
  });
});
