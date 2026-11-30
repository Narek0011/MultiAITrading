import { Body, Controller, Get, Header, Param, ParseIntPipe, Patch, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Request, Response } from 'express';
import { PairsService } from '../pairs/pairs.service';
import { ClientUser } from './client-user.entity';
import { ClientGuard } from './client.guard';
import { ClientsService } from './clients.service';

type ClientRequest = Request & { client: ClientUser };

@UseGuards(ClientGuard)
@Controller('app/api')
export class ClientApiController {
  constructor(
    private readonly clients: ClientsService,
    private readonly pairs: PairsService,
  ) {}

  @Get('me')
  async me(@Req() req: ClientRequest) {
    const [quota, hard] = await Promise.all([this.clients.quota(req.client), this.clients.hardQuota(req.client)]);
    return { user: { name: req.client.name, language: req.client.language }, quota, hard };
  }

  @Patch('me/language')
  async language(@Req() req: ClientRequest, @Body() body: { language: string }) {
    return { language: await this.clients.setLanguage(req.client, body.language) };
  }

  @Get('pairs')
  async listPairs() {
    return (await this.pairs.enabled()).map((p) => ({ id: p.id, symbol: p.symbol }));
  }

  @Post('analyze')
  analyze(@Req() req: ClientRequest, @Body() body: { pairId: number }) {
    return this.clients.analyze(req.client, Number(body.pairId));
  }

  /** Hard analytics: scans the pairs and gives one signal on the strongest. */
  @Post('hard')
  hard(@Req() req: ClientRequest) {
    return this.clients.hardAnalyze(req.client);
  }

  @Get('signals')
  async signals(@Req() req: ClientRequest) {
    return (await this.clients.history(req.client.id)).map(({ imageFile, ...s }) => ({ ...s, hasChart: !!imageFile }));
  }

  @Get('signals/:id/chart')
  @Header('Content-Type', 'image/png')
  @Header('Cache-Control', 'private, max-age=86400')
  async chart(@Req() req: ClientRequest, @Param('id', ParseIntPipe) id: number, @Res() res: Response) {
    res.send(await this.clients.chart(req.client.id, id));
  }
}
