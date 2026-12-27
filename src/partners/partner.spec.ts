import { parsePartners } from './partner.js';

const partner = {
  id: 'acme',
  apiKey: 'acme-api-key-000001',
  secret: 'acme-secret-that-is-long-enough-to-use',
};
const parse = (...entries: unknown[]) => parsePartners(JSON.stringify(entries));

describe('parsePartners', () => {
  it('accepts partners with and without an IP list', () => {
    const restricted = {
      id: 'globex',
      apiKey: 'globex-api-key-00001',
      secret: 'globex-secret-that-is-long-enough-too',
      allowedIps: ['203.0.113.10', '10.0.0.0/8', '2001:db8::/32'],
    };
    expect(parse(partner, restricted)).toEqual([partner, restricted]);
  });

  it.each([
    ['no partners', []],
    ['an entry that is not an object', [null]],
    ['a short secret', [{ ...partner, secret: 'short' }]],
    ['a missing API key', [{ ...partner, apiKey: undefined }]],
    ['a misspelled field', [{ ...partner, allowedIPs: ['10.0.0.1'] }]],
    ['an empty IP list', [{ ...partner, allowedIps: [] }]],
    ['a wrong address', [{ ...partner, allowedIps: ['10.0.0.300'] }]],
    ['a wrong range', [{ ...partner, allowedIps: ['10.0.0.0/33'] }]],
    ['a range without a size', [{ ...partner, allowedIps: ['10.0.0.0/'] }]],
    ['a repeated id', [partner, { ...partner, apiKey: 'other-api-key-0001' }]],
    ['a repeated API key', [partner, { ...partner, id: 'other' }]],
  ])('rejects %s', (_name, entries) => {
    expect(() => parse(...entries)).toThrow(/^Invalid PARTNERS/);
  });

  it('never shows a secret in an error', () => {
    const broken = JSON.stringify([partner]).slice(0, -1);
    for (const json of [
      broken,
      JSON.stringify([{ ...partner, id: 'NOT VALID' }]),
      JSON.stringify([partner, partner]),
    ]) {
      expect(() => parsePartners(json)).toThrow(
        expect.not.objectContaining({
          message: expect.stringMatching(/acme-(secret|api)/),
        }),
      );
    }
  });
});
