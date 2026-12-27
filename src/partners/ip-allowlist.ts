import { BlockList, isIP } from 'node:net';

/** Matches a caller's address against a list of addresses and CIDR ranges. */
export class IpAllowlist {
  private readonly ranges = new BlockList();

  constructor(entries: string[]) {
    for (const entry of entries) {
      const [address, prefix] = entry.split('/');
      if (prefix === undefined) {
        this.ranges.addAddress(address, family(address));
      } else {
        this.ranges.addSubnet(address, Number(prefix), family(address));
      }
    }
  }

  allows(ip: string | undefined): boolean {
    // A dual-stack server reports an IPv4 caller as ::ffff:203.0.113.10.
    const address = (ip ?? '').replace(/^::ffff:(?=\d+\.)/i, '');
    return isIP(address) !== 0 && this.ranges.check(address, family(address));
  }
}

function family(address: string): 'ipv4' | 'ipv6' {
  return isIP(address) === 6 ? 'ipv6' : 'ipv4';
}
