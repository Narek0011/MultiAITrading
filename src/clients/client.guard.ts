import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ClientAuthService } from './client-auth.service';

/** Lets signed-in, enabled clients through and puts their account on `req.client`. */
@Injectable()
export class ClientGuard implements CanActivate {
  constructor(private readonly auth: ClientAuthService) {}

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const user = await this.auth.current(req);
    if (!user) throw new UnauthorizedException('Session expired — please log in again');
    req.client = user;
    return true;
  }
}
