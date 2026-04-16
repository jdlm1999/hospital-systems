import { Entity, PrimaryColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('doctors')
export class DoctorOrmEntity {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 20, unique: true, name: 'id_number' })
  idNumber: string;

  @Column({ type: 'varchar', length: 90, name: 'first_name' })
  firstName: string;

  @Column({ type: 'varchar', length: 90, name: 'last_name' })
  lastName: string;

  @Column({ type: 'varchar', length: 200, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 20 })
  phone: string;

  @Column({ type: 'varchar', length: 200 })
  address: string;

  @Column({ type: 'varchar', length: 90 })
  city: string;

  @Column({ type: 'varchar', length: 50, unique: true, name: 'license_number' })
  licenseNumber: string;

  @Column({ type: 'date', name: 'hire_date' })
  hireDate: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
