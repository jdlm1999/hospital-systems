import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { RegisterUserCommand } from '../commands/register-user.command';
import { IUserRepository, USER_REPOSITORY } from '../../domain/repositories/user.repository.interface';
import { User } from '../../domain/entities/user.entity';
import { ConflictException } from '@app/shared/exceptions/conflict.exception';

export interface RegisterUserResult {
  accessToken: string;
  userId: string;
  role: string;
}

@CommandHandler(RegisterUserCommand)
export class RegisterUserHandler implements ICommandHandler<RegisterUserCommand> {
  constructor(
    @Inject(USER_REPOSITORY) private readonly userRepository: IUserRepository,
    private readonly jwtService: JwtService,
  ) {}

  async execute(command: RegisterUserCommand): Promise<RegisterUserResult> {
    const { email, password, role } = command;

    const alreadyExists = await this.userRepository.exists(email);
    if (alreadyExists) {
      throw new ConflictException(`User with email '${email}' already exists`);
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = User.create({ id: uuidv4(), email, passwordHash, role });
    const saved = await this.userRepository.save(user);

    const accessToken = this.jwtService.sign({
      sub: saved.id,
      email: saved.email,
      role: saved.role,
    });

    return { accessToken, userId: saved.id, role: saved.role };
  }
}
