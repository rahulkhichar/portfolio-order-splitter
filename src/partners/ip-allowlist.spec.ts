import { IpAllowlist } from './ip-allowlist.js';

describe('IpAllowlist', () => {
  const allowlist = new IpAllowlist([
    '203.0.113.10',
    '10.0.0.0/8',
    '2001:db8::/32',
  ]);

  it.each([
    ['203.0.113.10', true],
    ['::ffff:203.0.113.10', true],
    ['10.200.3.4', true],
    ['2001:db8::1', true],
    ['203.0.113.11', false],
    ['11.0.0.1', false],
    ['2001:db9::1', false],
    ['not-an-ip', false],
    [undefined, false],
  ])('%s -> %s', (ip, expected) => {
    expect(allowlist.allows(ip)).toBe(expected);
  });
});
