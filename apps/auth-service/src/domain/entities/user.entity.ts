import { UserRole } from '@app/shared/decorators/roles.decorator';

export class User {
  constructor(
    public readonly id: string,
    public readonly email: string,
    public readonly passwordHash: string,
    public readonly role: UserRole,
    public readonly createdAt: Date,
  ) {}

  static create(props: {
    id: string;
    email: string;
    passwordHash: string;
    role: UserRole;
  }): User {
    return new User(props.id, props.email, props.passwordHash, props.role, new Date());
  }

  hasRole(role: UserRole): boolean {
    return this.role === role;
  }
}
