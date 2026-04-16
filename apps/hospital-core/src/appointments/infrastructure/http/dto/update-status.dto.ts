import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { AppointmentStatus } from '../../../domain/entities/appointment.entity';

export class UpdateStatusDto {
  @ApiProperty({ enum: [AppointmentStatus.ASISTIO, AppointmentStatus.NO_ASISTIO] })
  @IsEnum([AppointmentStatus.ASISTIO, AppointmentStatus.NO_ASISTIO], {
    message: 'Status must be ASISTIO or NO_ASISTIO',
  })
  status: AppointmentStatus;
}
