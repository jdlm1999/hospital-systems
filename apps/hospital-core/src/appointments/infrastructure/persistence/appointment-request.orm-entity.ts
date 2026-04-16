import { Entity, PrimaryColumn, Column, CreateDateColumn } from 'typeorm';
import { AppointmentRequestStatus } from '../../domain/entities/appointment-request.entity';

@Entity('appointment_requests')
export class AppointmentRequestOrmEntity {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ name: 'patient_id_number', length: 20 })
  patientIdNumber: string;

  @Column({ name: 'doctor_id_number', length: 20 })
  doctorIdNumber: string;

  @Column({ type: 'timestamptz', name: 'appointment_date' })
  appointmentDate: Date;

  @Column({ type: 'enum', enum: AppointmentRequestStatus, default: AppointmentRequestStatus.PENDING })
  status: AppointmentRequestStatus;

  @Column({ name: 'appointment_id', nullable: true, type: 'uuid' })
  appointmentId: string | null;

  @Column({ name: 'failure_reason', nullable: true, type: 'text' })
  failureReason: string | null;

  @Column({ name: 'requested_by', length: 36 })
  requestedBy: string;

  @Column({ name: 'requested_by_role', length: 20 })
  requestedByRole: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @Column({ name: 'processed_at', nullable: true, type: 'timestamptz' })
  processedAt: Date | null;
}
