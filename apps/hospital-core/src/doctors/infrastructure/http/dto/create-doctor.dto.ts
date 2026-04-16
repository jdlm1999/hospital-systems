import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateDoctorDto {
  @ApiProperty({ example: '99887766' })
  @IsString()
  @Matches(/^\d+$/, { message: 'idNumber must contain only digits' })
  @MaxLength(20)
  idNumber: string;

  @ApiProperty({ example: 'Ana' })
  @IsString() @MinLength(1) @MaxLength(90)
  firstName: string;

  @ApiProperty({ example: 'García' })
  @IsString() @MinLength(1) @MaxLength(90)
  lastName: string;

  @ApiProperty({ example: 'ana.garcia@hospital.com' })
  @IsEmail() @MaxLength(200)
  email: string;

  @ApiProperty({ example: '3001112233' })
  @IsString() @MaxLength(20)
  phone: string;

  @ApiProperty({ example: 'Av. El Dorado #68C-61' })
  @IsString() @MaxLength(200)
  address: string;

  @ApiProperty({ example: 'Bogotá' })
  @IsString() @MaxLength(90)
  city: string;

  @ApiProperty({ example: 'MED-12345', description: 'Professional license number' })
  @IsString() @MinLength(3) @MaxLength(50)
  licenseNumber: string;

  @ApiProperty({ example: '2020-01-15', description: 'Hire date (YYYY-MM-DD)' })
  @IsDateString()
  hireDate: string;
}
