import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsString, MaxLength, MinLength } from 'class-validator';

export class AddMedicalOrderDto {
  @ApiProperty({ example: 'Reposo absoluto por 3 días' })
  @IsString()
  @MinLength(5)
  description: string;

  @ApiProperty({ example: '2026-06-01' })
  @IsDateString()
  expiryDate: string;

  @ApiProperty({ example: 'Medicina General' })
  @IsString()
  @MaxLength(100)
  specialty: string;
}
