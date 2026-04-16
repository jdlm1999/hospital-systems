import { Entity, PrimaryColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { AppointmentOrmEntity } from './appointment.orm-entity';

@Entity('medical_orders')
export class MedicalOrderOrmEntity {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ name: 'appointment_id' })
  appointmentId: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'date', name: 'expiry_date' })
  expiryDate: Date;

  @Column({ type: 'varchar', length: 100 })
  specialty: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ManyToOne(() => AppointmentOrmEntity, (a) => a.medicalOrders)
  @JoinColumn({ name: 'appointment_id' })
  appointment: AppointmentOrmEntity;
}
