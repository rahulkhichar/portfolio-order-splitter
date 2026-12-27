import { WriteQueue } from './write-queue.js';

describe('WriteQueue', () => {
  it('runs one write at a time and continues after a failure', async () => {
    const queue = new WriteQueue();
    const events: string[] = [];
    const write = (name: string, fails = false) =>
      queue.run(async () => {
        events.push(`${name} starts`);
        await new Promise((resolve) => setTimeout(resolve, 5));
        events.push(`${name} ends`);
        if (fails) throw new Error(name);
        return name;
      });

    const results = await Promise.allSettled([write('a', true), write('b')]);

    expect(results.map(({ status }) => status)).toEqual([
      'rejected',
      'fulfilled',
    ]);
    expect(events).toEqual(['a starts', 'a ends', 'b starts', 'b ends']);
  });
});
