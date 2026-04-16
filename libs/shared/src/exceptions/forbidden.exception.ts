import { DomainException } from './base.exception';

export class ForbiddenException extends DomainException {
  constructor(message: string = 'Access denied') {
    super(message, 'FORBIDDEN');
  }
}
