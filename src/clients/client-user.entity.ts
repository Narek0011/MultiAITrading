import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type ClientLang = 'en' | 'ru' | 'hy';
export const CLIENT_LANGS: ClientLang[] = ['en', 'ru', 'hy'];

/** A web app account the admin creates and hands out (login + password). Separate from admin_users on purpose. */
@Entity('client_users')
export class ClientUser {
  @PrimaryGeneratedColumn()
  id: number;

  /** Stored lowercased. */
  @Column({ unique: true })
  login: string;

  @Column()
  passwordHash: string;

  @Column({ default: '' })
  name: string;

  @Column({ type: 'text', default: '' })
  note: string;

  @Column({ default: true })
  enabled: boolean;

  @Column({ type: 'varchar', length: 2, default: 'en' })
  language: ClientLang;

  /** Own daily limit; null = the default from settings. */
  @Column({ type: 'int', nullable: true })
  signalsPerDay: number | null;

  /** Own hard analytics runs per day; null = the default from settings. */
  @Column({ type: 'int', nullable: true })
  hardPerDay: number | null;

  /** Own cooldown in minutes; null = the default from settings. */
  @Column({ type: 'int', nullable: true })
  cooldownMinutes: number | null;

  /** When the last signal was given — the cooldown runs from here. */
  @Column({ type: 'timestamptz', nullable: true })
  lastAnalysisAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastLoginAt: Date | null;

  /** Bumped on password reset / disable so existing sessions stop working. */
  @Column({ type: 'int', default: 0 })
  tokenVersion: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
