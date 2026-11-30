import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BotModule } from '../bot/bot.module';
import { ChartsModule } from '../charts/charts.module';
import { PairsModule } from '../pairs/pairs.module';
import { SignalsModule } from '../signals/signals.module';
import { LandingController } from './landing.controller';
import { Click } from './click.entity';
import { ClicksService } from './clicks.service';
import { Visit } from './visit.entity';
import { VisitsService } from './visits.service';

@Module({
  imports: [TypeOrmModule.forFeature([Visit, Click]), BotModule, ChartsModule, PairsModule, SignalsModule],
  controllers: [LandingController],
  providers: [VisitsService, ClicksService],
  exports: [VisitsService, ClicksService],
})
export class LandingModule {}
