import { Body, Controller, Get, Post, Query, Req, Res } from '@nestjs/common';
import { Request, Response } from 'express';
import { existsSync } from 'fs';
import { join } from 'path';
import { SettingsService } from '../settings/settings.service';
import { CLIENT_COOKIE, CLIENT_SESSION_DAYS, ClientAuthService } from './client-auth.service';
import { CLIENT_LANGS, ClientLang } from './client-user.entity';
import { ClientsService } from './clients.service';
import { CLIENT_DICTIONARIES, CLIENT_LANG_NAMES } from './i18n';

const LANG_COOKIE = 'mat_app_lang';
/** The minified build of the app script (npm run build); the readable source in development. */
const APP_SCRIPT = existsSync(join(process.cwd(), 'public', 'js', 'app.min.js')) ? 'app.min.js' : 'app.js';
const isLang = (v: unknown): v is ClientLang => CLIENT_LANGS.includes(v as ClientLang);
const langMenu = (lang: ClientLang) => CLIENT_LANGS.map((code) => ({ code, label: code.toUpperCase(), name: CLIENT_LANG_NAMES[code], active: code === lang }));
const LOGIN_ERRORS: Record<string, 'disabled' | 'appDisabled'> = { account_disabled: 'disabled', app_disabled: 'appDisabled' };

/** The client web app: login page and the analysis terminal. */
@Controller('app')
export class ClientPagesController {
  constructor(
    private readonly auth: ClientAuthService,
    private readonly clients: ClientsService,
    private readonly settings: SettingsService,
  ) {}

  @Get()
  async dashboard(@Query('lang') q: string, @Req() req: Request, @Res() res: Response) {
    const user = await this.auth.current(req);
    if (!user) return res.redirect('/app/login');
    // Picking a language in the app saves it on the account.
    const lang = isLang(q) ? await this.clients.setLanguage(user, q) : user.language;
    const t = CLIENT_DICTIONARIES[lang];
    res.render('app/dashboard', {
      layout: false,
      lang,
      t,
      langs: langMenu(lang),
      script: APP_SCRIPT,
      boot: { lang, t: t.js, pace: this.settings.get('clients').minAnalysisSeconds },
      user: { name: user.name },
    });
  }

  @Get('login')
  async loginPage(@Query('lang') q: string, @Req() req: Request, @Res() res: Response) {
    if (await this.auth.current(req)) return res.redirect('/app');
    res.render('app/login', this.loginView(this.lang(q, req, res)));
  }

  @Post('login')
  async login(@Body() body: { login: string; password: string }, @Query('lang') q: string, @Req() req: Request, @Res() res: Response) {
    const lang = this.lang(q, req, res);
    const t = CLIENT_DICTIONARIES[lang].login;
    try {
      const token = await this.auth.login(body.login, body.password, req.ip ?? 'unknown');
      if (!token) return res.status(401).render('app/login', this.loginView(lang, t.wrong, body.login));
      res.cookie(CLIENT_COOKIE, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: req.secure,
        maxAge: CLIENT_SESSION_DAYS * 24 * 3_600_000,
        path: '/',
      });
      res.redirect('/app');
    } catch (err: any) {
      const key = LOGIN_ERRORS[err.message];
      res.status(key ? 403 : 429).render('app/login', this.loginView(lang, key ? t[key] : t.tooMany, body.login));
    }
  }

  @Get('logout')
  logout(@Res() res: Response) {
    res.clearCookie(CLIENT_COOKIE, { path: '/' });
    res.redirect('/app/login');
  }

  private loginView(lang: ClientLang, error?: string, login?: string) {
    return { layout: false, lang, t: CLIENT_DICTIONARIES[lang], langs: langMenu(lang), error, login };
  }

  /** ?lang= (remembered in a cookie) → the cookie → the browser's language → English. */
  private lang(q: string, req: Request, res: Response): ClientLang {
    if (isLang(q)) {
      res.cookie(LANG_COOKIE, q, { maxAge: 365 * 24 * 3_600_000, sameSite: 'lax' });
      return q;
    }
    const saved = req.cookies?.[LANG_COOKIE];
    if (isLang(saved)) return saved;
    const browser = (req.headers['accept-language'] ?? '').slice(0, 2).toLowerCase();
    return isLang(browser) ? browser : 'en';
  }
}
