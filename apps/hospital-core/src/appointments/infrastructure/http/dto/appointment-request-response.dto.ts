import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AppointmentRequestResponseDto {
  @ApiProperty({ example: 'uuid-v4', description: 'Request ID for polling' })
  id: string;

  @ApiProperty({ enum: ['PENDING', 'COMPLETED', 'FAILED'], description: 'Current processing status' })
  status: string;

  @ApiPropertyOptional({ example: 'uuid-v4', description: 'Created appointment ID (only when COMPLETED)' })
  appointmentId: string | null;

  @ApiPropertyOptional({ description: 'Reason for failure (only when FAILED)' })
  failureReason: string | null;

  @ApiProperty()
  createdAt: Date;

  @ApiPropertyOptional({ description: 'When the request was processed (COMPLETED or FAILED)' })
  processedAt: Date | null;
}
