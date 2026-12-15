import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('lead_maps_usage')
export class MapsUsage {
  @PrimaryColumn({ type: 'date' })
  day: string;

  @Column({ type: 'integer' })
  requests: number;
}
