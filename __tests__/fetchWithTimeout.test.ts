import { fetchWithTimeout } from '../features/shared/fetchWithTimeout';

describe('fetchWithTimeout', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
    jest.useRealTimers();
  });

  it('gives up on a request that hangs', async () => {
    jest.useFakeTimers();
    global.fetch = jest.fn((_input: any, init: any) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new Error('aborted')));
    })) as any;

    const pending = fetchWithTimeout(5000)('https://example.test');
    jest.advanceTimersByTime(5000);
    await expect(pending).rejects.toThrow('aborted');
  });

  it('passes a quick answer through', async () => {
    global.fetch = jest.fn(async () => ({ ok: true, status: 200 })) as any;
    await expect(fetchWithTimeout(5000)('https://example.test', { method: 'POST' })).resolves.toMatchObject({ ok: true });
    expect((global.fetch as jest.Mock).mock.calls[0][1]).toMatchObject({ method: 'POST' });
  });
});
