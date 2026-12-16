// On weak school wifi a request can hang for minutes. Giving up lets the app fall back to what the phone has.
export const fetchWithTimeout = (timeoutMs: number): typeof fetch => (input, init) => {
  const controller = new AbortController();
  const outer = init?.signal;
  if (outer?.aborted) controller.abort();
  outer?.addEventListener?.('abort', () => controller.abort());
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
};
