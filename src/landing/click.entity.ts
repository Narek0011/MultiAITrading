import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { ClickPlace, ClickTarget } from './clicks';

/** A click on a landing page Telegram button (support chat, bot, channel, news) — for Admin → Button clicks. */
@Entity('landing_clicks')
export class Click {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column()
  ip: string;

  @Column({ type: 'varchar', length: 2, nullable: true })
  country: string | null;

  @Index()
  @Column({ type: 'varchar', length: 12 })
  target: ClickTarget;

  @Column({ type: 'varchar', length: 12 })
  place: ClickPlace;

  @Column({ type: 'varchar', length: 4, nullable: true })
  lang: string | null;

  /** Where the person came to the site from (their latest visit's source). */
  @Column({ type: 'varchar', length: 24, nullable: true })
  source: string | null;

  @Column({ type: 'varchar', length: 8 })
  device: 'mobile' | 'desktop';

  @Index()
  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
