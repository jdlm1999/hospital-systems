import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsString, Matches, MaxLength } from 'class-validator';

export class CreateAppointmentDto {
  @ApiProperty({ example: '12345678', description: 'Patient national ID number' })
  @IsString()
  @Matches(/^\d+$/, { message: 'patientIdNumber must contain only digits' })
  @MaxLength(20)
  patientIdNumber: string;

  @ApiProperty({ example: '99887766', description: 'Doctor national ID number' })
  @IsString()
  @Matches(/^\d+$/, { message: 'doctorIdNumber must contain only digits' })
  @MaxLength(20)
  doctorIdNumber: string;

  @ApiProperty({ example: '2026-05-01T10:00:00Z', description: 'ISO 8601 appointment datetime' })
  @IsDateString()
  appointmentDate: string;
}
