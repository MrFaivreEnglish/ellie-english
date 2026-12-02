import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CloudProgressItem, CloudProgressType } from './accountStorage';

// What still has to reach the account online. Every local change joins the next grouped upload
// (see flushQueuedCloudUploads) and is noted here until that upload succeeds; if it fails (no
// network, server down) or the app closes first, the periodic sync sends it later. Without this
// list the periodic sync cannot know what is missing and would have to re-upload everything
// every time.

const PENDING_KEY = '@ellie_pending_cloud_uploads_v1';
const FULL_UPLOAD_KEY = '@ellie_last_full_cloud_upload_v1';

export const cloudItemId = (type: CloudProgressType, itemKey: string) => `${type}:${itemKey.trim()}`;

// Marks arrive from many places at once (a finished lesson saves dozens of items); the
// read-modify-write is queued so none of them overwrite each other.
let writeQueue: Promise<void> = Promise.resolve();
const enqueue = (work: () => Promise<void>) => {
  writeQueue = writeQueue.then(work, work);
  return writeQueue;
};

const readPending = async (): Promise<string[]> => {
  try {
    const raw = await AsyncStorage.getItem(PENDING_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string' && id.length > 0) : [];
  } catch {
    return [];
  }
};

const writePending = async (ids: string[]) => {
  try {
    if (ids.length === 0) await AsyncStorage.removeItem(PENDING_KEY);
    else await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(ids));
  } catch {}
};

export const markCloudUploadPending = (type: CloudProgressType, itemKey: string) =>
  enqueue(async () => {
    const id = cloudItemId(type, itemKey);
    const ids = await readPending();
    if (ids.includes(id)) return;
    await writePending([...ids, id]);
  });

export const getPendingCloudUploads = async (): Promise<Set<string>> => {
  await writeQueue.catch(() => {});
  return new Set(await readPending());
};

export const clearPendingCloudUploads = (ids: Iterable<string>) =>
  enqueue(async () => {
    const done = new Set(ids);
    if (done.size === 0) return;
    await writePending((await readPending()).filter((id) => !done.has(id)));
  });

export const clearAllPendingCloudUploads = () => enqueue(() => writePending([]));

export const pickPendingItems = (items: CloudProgressItem[], pending: Set<string>) =>
  items.filter((item) => pending.has(cloudItemId(item.type, item.itemKey)));

const todayKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${`${now.getMonth() + 1}`.padStart(2, '0')}-${`${now.getDate()}`.padStart(2, '0')}`;
};

// One full copy a day stays as a safety net, in case an item was changed without going
// through the per-item upload.
export const wasFullCloudUploadToday = async () => {
  try {
    return (await AsyncStorage.getItem(FULL_UPLOAD_KEY)) === todayKey();
  } catch {
    return false;
  }
};

export const markFullCloudUploadToday = async () => {
  try {
    await AsyncStorage.setItem(FULL_UPLOAD_KEY, todayKey());
  } catch {}
};

export const clearFullCloudUploadMark = async () => {
  try {
    await AsyncStorage.removeItem(FULL_UPLOAD_KEY);
  } catch {}
};
