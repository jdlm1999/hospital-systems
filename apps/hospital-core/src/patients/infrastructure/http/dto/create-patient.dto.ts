import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreatePatientDto {
  @ApiProperty({ example: '1234567890', description: 'Numeric ID, max 20 chars' })
  @IsString()
  @Matches(/^\d+$/, { message: 'idNumber must contain only digits' })
  @MaxLength(20)
  idNumber: string;

  @ApiProperty({ example: 'John' })
  @IsString()
  @MinLength(1)
  @MaxLength(90)
  firstName: string;

  @ApiProperty({ example: 'Doe' })
  @IsString()
  @MinLength(1)
  @MaxLength(90)
  lastName: string;

  @ApiProperty({ example: 'john.doe@email.com' })
  @IsEmail({}, { message: 'Must be a valid email address' })
  @MaxLength(200)
  email: string;

  @ApiProperty({ example: '3001234567' })
  @IsString()
  @MaxLength(20)
  phone: string;

  @ApiProperty({ example: 'Calle 123 #45-67' })
  @IsString()
  @MaxLength(200)
  address: string;

  @ApiProperty({ example: 'Bogotá' })
  @IsString()
  @MaxLength(90)
  city: string;
}
