import { Entity, PrimaryColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, OneToMany } from 'typeorm';
import { AppointmentStatus } from '../../domain/entities/appointment.entity';
import { PatientOrmEntity } from '../../../patients/infrastructure/persistence/patient.orm-entity';
import { DoctorOrmEntity } from '../../../doctors/infrastructure/persistence/doctor.orm-entity';
import { MedicalOrderOrmEntity } from './medical-order.orm-entity';

@Entity('appointments')
export class AppointmentOrmEntity {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ name: 'patient_id' })
  patientId: string;

  @Column({ name: 'doctor_id' })
  doctorId: string;

  @Column({ type: 'timestamptz', name: 'appointment_date' })
  appointmentDate: Date;

  @Column({ type: 'enum', enum: AppointmentStatus, default: AppointmentStatus.PROGRAMADA })
  status: AppointmentStatus;

  @Column({ type: 'timestamptz', name: 'status_updated_at', nullable: true })
  statusUpdatedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => PatientOrmEntity)
  @JoinColumn({ name: 'patient_id' })
  patient: PatientOrmEntity;

  @ManyToOne(() => DoctorOrmEntity)
  @JoinColumn({ name: 'doctor_id' })
  doctor: DoctorOrmEntity;

  @OneToMany(() => MedicalOrderOrmEntity, (o) => o.appointment)
  medicalOrders: MedicalOrderOrmEntity[];
}
