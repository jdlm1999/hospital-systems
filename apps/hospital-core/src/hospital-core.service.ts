import { Injectable } from '@nestjs/common';

@Injectable()
export class HospitalCoreService {
  getHello(): string {
    return 'Hello World!';
  }
}
