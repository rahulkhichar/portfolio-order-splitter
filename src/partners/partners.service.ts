import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Environment } from '../config/environment.js';
import { IpAllowlist } from './ip-allowlist.js';
import { parsePartners, Partner } from './partner.js';

/** The partners allowed to call the API, loaded from settings at startup. */
@Injectable()
export class PartnersService {
  // Looked up by hash, so the lookup time says nothing about the real keys.
  private readonly partnersByKeyHash: Map<string, Partner>;
  private readonly allowlists = new Map<string, IpAllowlist>();

  constructor(config: ConfigService<Environment, true>) {
    const partners = parsePartners(config.get('PARTNERS', { infer: true }));
    this.partnersByKeyHash = new Map(
      partners.map((partner) => [sha256(partner.apiKey), partner]),
    );
    for (const { id, allowedIps } of partners) {
      if (allowedIps) {
        this.allowlists.set(id, new IpAllowlist(allowedIps));
      }
    }
  }

  findByApiKey(apiKey: string): Partner | undefined {
    return this.partnersByKeyHash.get(sha256(apiKey));
  }

  /** The IP check is optional: partners without a list may call from anywhere. */
  mayCallFrom(partner: Partner, ip: string | undefined): boolean {
    return this.allowlists.get(partner.id)?.allows(ip) ?? true;
  }
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
