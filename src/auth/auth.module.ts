import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { PartnersService } from '../partners/partners.service.js';
import { PartnerAuthGuard } from './partner-auth.guard.js';

/** Protects every route by default. Use @Public() to open one. */
@Module({
  providers: [
    PartnersService,
    { provide: APP_GUARD, useClass: PartnerAuthGuard },
  ],
})
export class AuthModule {}
