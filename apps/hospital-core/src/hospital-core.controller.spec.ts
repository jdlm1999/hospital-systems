import { Test, TestingModule } from '@nestjs/testing';
import { HospitalCoreController } from './hospital-core.controller';
import { HospitalCoreService } from './hospital-core.service';

describe('HospitalCoreController', () => {
  let hospitalCoreController: HospitalCoreController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [HospitalCoreController],
      providers: [HospitalCoreService],
    }).compile();

    hospitalCoreController = app.get<HospitalCoreController>(HospitalCoreController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(hospitalCoreController.getHello()).toBe('Hello World!');
    });
  });
});
