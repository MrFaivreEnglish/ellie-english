import { PROGRESS_PULL_CLOCK_MARGIN_MS, localDayKey, progressPullSince } from '../features/account/progressPullStorage';

describe('which progress a launch asks for', () => {
  const now = new Date(2026, 11, 13, 15, 0, 0).getTime();
  const today = localDayKey(now);

  it('asks for everything the first time and on a new day', () => {
    expect(progressPullSince(null, now)).toBeNull();
    expect(progressPullSince({ lastPullAt: now - 1000, fullPullDay: localDayKey(now - 24 * 3600 * 1000) }, now)).toBeNull();
  });

  it('asks only for what came since the last pull, an hour further back for phone clocks', () => {
    const lastPullAt = now - 30 * 60 * 1000;
    expect(progressPullSince({ lastPullAt, fullPullDay: today }, now)).toBe(
      new Date(lastPullAt - PROGRESS_PULL_CLOCK_MARGIN_MS).toISOString()
    );
  });

  it('asks for everything when the saved time makes no sense', () => {
    expect(progressPullSince({ lastPullAt: now + 60_000, fullPullDay: today }, now)).toBeNull();
    expect(progressPullSince({ lastPullAt: 0, fullPullDay: today }, now)).toBeNull();
  });
});
