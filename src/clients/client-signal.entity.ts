import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { SignalStyle } from '../settings/settings.types';

export type ClientSignalStatus = 'OPEN' | 'WIN' | 'LOSS' | 'EXPIRED';
/** 'normal' = the client picked the pair; 'hard' = hard analytics picked the strongest pair. */
export type ClientSignalKind = 'normal' | 'hard';

/** A signal a client got from the web app. Kept apart from `signals` so it never touches channel stats or limits. */
@Entity('client_signals')
export class ClientSignal {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column()
  clientId: number;

  @Column()
  pair: string;

  @Column({ type: 'varchar', length: 8, default: 'normal' })
  kind: ClientSignalKind;

  @Column({ type: 'varchar', length: 4 })
  direction: 'BUY' | 'SELL';

  @Column({ type: 'int' })
  confidence: number;

  @Column({ type: 'double precision' })
  entry: number;

  @Column({ type: 'double precision' })
  stopLoss: number;

  @Column({ type: 'double precision' })
  takeProfit1: number;

  @Column({ type: 'double precision' })
  takeProfit2: number;

  @Column({ type: 'varchar', length: 6 })
  mode: 'AI' | 'CUSTOM';

  @Column({ type: 'varchar', length: 8 })
  timeframe: string;

  @Column({ type: 'varchar', length: 8, default: 'forex' })
  style: SignalStyle;

  @Column({ type: 'int', nullable: true })
  expiryMinutes: number | null;

  @Column({ type: 'timestamptz', nullable: true })
  expiresAt: Date | null;

  @Column({ type: 'double precision', nullable: true })
  exitPrice: number | null;

  @Column({ type: 'text', default: '' })
  reasoning: string;

  @Column({ type: 'varchar', nullable: true })
  imageFile: string | null;

  @Index()
  @Column({ type: 'varchar', length: 8, default: 'OPEN' })
  status: ClientSignalStatus;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  closedAt: Date | null;
}
