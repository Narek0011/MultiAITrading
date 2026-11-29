import { JwtService } from '@nestjs/jwt';
import { AuthService, SESSION_COOKIE } from '../admin/auth.service';
import { CLIENT_COOKIE, ClientAuthService } from './client-auth.service';

const jwt = new JwtService({ secret: 'test-secret-1234567890' });
const req = (cookie: string, token: string) => ({ cookies: { [cookie]: token } }) as any;

describe('admin session', () => {
  const admin = new AuthService({} as any, jwt, {} as any);

  it('accepts an admin token', async () => {
    expect(await admin.verify(req(SESSION_COOKIE, await jwt.signAsync({ sub: 1, email: 'a@b.c' })))).toBe(true);
  });

  it('rejects a client token put into the admin cookie', async () => {
    expect(await admin.verify(req(SESSION_COOKIE, await jwt.signAsync({ sub: 1, role: 'client', v: 0 })))).toBe(false);
  });
});

describe('client session', () => {
  const user = { id: 7, enabled: true, tokenVersion: 2 };
  const repo = { findOneBy: jest.fn(async () => ({ ...user })) };
  const auth = new ClientAuthService(repo as any, jwt, {} as any);
  const token = (v: number, extra: object = {}) => jwt.signAsync({ sub: 7, role: 'client', v, ...extra });

  it('returns the account for a valid token', async () => {
    expect(await auth.current(req(CLIENT_COOKIE, await token(2)))).toMatchObject({ id: 7 });
  });

  it('rejects a token from before a password reset', async () => {
    expect(await auth.current(req(CLIENT_COOKIE, await token(1)))).toBeNull();
  });

  it('rejects a disabled account', async () => {
    repo.findOneBy.mockResolvedValueOnce({ ...user, enabled: false });
    expect(await auth.current(req(CLIENT_COOKIE, await token(2)))).toBeNull();
  });

  it('rejects an admin token', async () => {
    expect(await auth.current(req(CLIENT_COOKIE, await jwt.signAsync({ sub: 7, email: 'a@b.c' })))).toBeNull();
  });
});
