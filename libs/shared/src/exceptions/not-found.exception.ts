import { DomainException } from './base.exception';

export class NotFoundException extends DomainException {
  constructor(entity: string, identifier: string) {
    super(`${entity} with identifier '${identifier}' was not found`, 'NOT_FOUND');
  }
}
