import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalysisModule } from '../analysis/analysis.module';
import { ChartsModule } from '../charts/charts.module';
import { MarketDataModule } from '../market-data/market-data.module';
import { PairsModule } from '../pairs/pairs.module';
import { ClientApiController } from './client-api.controller';
import { ClientAuthService } from './client-auth.service';
import { ClientPagesController } from './client-pages.controller';
import { ClientSignal } from './client-signal.entity';
import { ClientUser } from './client-user.entity';
import { ClientGuard } from './client.guard';
import { ClientsService } from './clients.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([ClientUser, ClientSignal]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.get<string>('JWT_SECRET');
        if (!secret || secret.length < 16) throw new Error('JWT_SECRET must be set (16+ characters)');
        return { secret };
      },
    }),
    AnalysisModule,
    ChartsModule,
    MarketDataModule,
    PairsModule,
  ],
  controllers: [ClientPagesController, ClientApiController],
  providers: [ClientAuthService, ClientsService, ClientGuard],
  exports: [ClientsService],
})
export class ClientsModule {}
