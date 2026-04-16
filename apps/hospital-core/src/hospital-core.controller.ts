import { Controller, Get } from '@nestjs/common';
import { HospitalCoreService } from './hospital-core.service';

@Controller()
export class HospitalCoreController {
  constructor(private readonly hospitalCoreService: HospitalCoreService) {}

  @Get()
  getHello(): string {
    return this.hospitalCoreService.getHello();
  }
}
