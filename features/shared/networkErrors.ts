// True when a request never got an answer: no internet, a dropped connection or a timeout.
export const isNetworkError = (error: unknown) => {
  const text = String((error as { message?: unknown } | null)?.message ?? error ?? '').toLowerCase();
  const name = String((error as { name?: unknown } | null)?.name ?? '');
  return name === 'AbortError'
    || name === 'TimeoutError'
    || /failed to fetch|network request failed|networkerror|load failed|aborted|timed? ?out|fetch failed/.test(text);
};
