import { UserRole } from '@app/shared/decorators/roles.decorator';

export class RegisterUserCommand {
  constructor(
    public readonly email: string,
    public readonly password: string,
    public readonly role: UserRole,
  ) {}
}
