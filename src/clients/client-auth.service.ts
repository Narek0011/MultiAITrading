import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Request } from 'express';
import { Repository } from 'typeorm';
import { LoginLimiter } from '../common/login-limiter';
import { SettingsService } from '../settings/settings.service';
import { ClientUser } from './client-user.entity';

export const CLIENT_COOKIE = 'mat_client';
export const CLIENT_SESSION_DAYS = 30;

interface ClientToken {
  sub: number;
  role: 'client';
  v: number;
}

@Injectable()
export class ClientAuthService {
  private readonly limiter = new LoginLimiter();

  constructor(
    @InjectRepository(ClientUser) private readonly repo: Repository<ClientUser>,
    private readonly jwt: JwtService,
    private readonly settings: SettingsService,
  ) {}

  hash(password: string) {
    return bcrypt.hash(password, 12);
  }

  /** Signed session token, or null for wrong credentials. Throws when locked out or the account/app is off. */
  async login(login: string, password: string, ip: string): Promise<string | null> {
    this.limiter.check(ip);
    const user = await this.repo.findOneBy({ login: (login ?? '').toLowerCase().trim() });
    const ok = !!user && (await bcrypt.compare(password ?? '', user.passwordHash));
    if (!ok) {
      this.limiter.fail(ip);
      return null;
    }
    this.limiter.reset(ip);
    if (!user.enabled) throw new Error('account_disabled');
    if (!this.settings.get('clients').enabled) throw new Error('app_disabled');
    await this.repo.update(user.id, { lastLoginAt: new Date() });
    const payload: ClientToken = { sub: user.id, role: 'client', v: user.tokenVersion };
    return this.jwt.signAsync(payload, { expiresIn: `${CLIENT_SESSION_DAYS}d` });
  }

  /** The signed-in, enabled client for this request, or null. */
  async current(req: Request): Promise<ClientUser | null> {
    const token = req.cookies?.[CLIENT_COOKIE];
    if (!token) return null;
    try {
      const payload = await this.jwt.verifyAsync<ClientToken>(token);
      if (payload.role !== 'client') return null;
      const user = await this.repo.findOneBy({ id: payload.sub });
      if (!user || !user.enabled || user.tokenVersion !== payload.v) return null;
      return user;
    } catch {
      return null;
    }
  }
}
