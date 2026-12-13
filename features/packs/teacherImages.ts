import { supabaseUrl } from '../../lib/config';
import { getSupabaseClient } from '../account/accountStorage';

export const TEACHER_IMAGE_BUCKET = 'teacher-images';
export const MAX_SOURCE_IMAGE_BYTES = 15 * 1024 * 1024;
// Card pictures are small; the lesson image is a full sheet students read, so it stays large.
export const THUMBNAIL_MAX_SIDE = 640;
// Worksheets are text: 1600 px on the long side of a tall sheet blurred the small print.
export const LESSON_IMAGE_MAX_SIDE = 2800;
// The teacher-images bucket refuses files over 5 MB; stay a little under.
const MAX_UPLOAD_BYTES = 4.8 * 1024 * 1024;
const UPLOAD_MIMES = ['image/webp', 'image/jpeg', 'image/png'];
const WEBP_QUALITIES = [0.95, 0.9, 0.82, 0.72];

export const extensionForMime = (mime: string) => (mime === 'image/webp' ? 'webp' : mime === 'image/jpeg' ? 'jpg' : 'png');

// Uploads go to a folder named after the teacher's user id; the storage rule enforces it.
export const buildTeacherImagePath = (
  userId: string,
  mime: string,
  now = Date.now(),
  random = Math.random().toString(36).slice(2, 8)
) => `${userId}/${now}-${random}.${extensionForMime(mime)}`;

export const publicTeacherImageUrl = (path: string, baseUrl = supabaseUrl) =>
  `${baseUrl}/storage/v1/object/public/${TEACHER_IMAGE_BUCKET}/${path}`;

export const scaleToFit = (width: number, height: number, maxSide: number) => {
  const longest = Math.max(width, height);
  if (longest <= maxSide) return { width, height };
  const ratio = maxSide / longest;
  return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) };
};

const requireBrowser = () => {
  if (typeof document === 'undefined') throw new Error('Uploading pictures works in the browser.');
};

// Opens the browser's file chooser. Resolves null if the teacher closes it without choosing.
export const pickFile = (accept: string): Promise<File | null> =>
  new Promise((resolve, reject) => {
    try {
      requireBrowser();
    } catch (error) {
      reject(error);
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });

export const pickImageFile = () => pickFile('image/*');

// Shrinks the picture in the browser first: phone photos are several MB, students are on mobile data.
export const resizeImage = async (file: File, maxSide: number): Promise<Blob> => {
  requireBrowser();
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file.');
  if (file.size > MAX_SOURCE_IMAGE_BYTES) throw new Error('This image is too large. Choose one under 15 MB.');

  const bitmap = await createImageBitmap(file);
  const { width, height } = scaleToFit(bitmap.width, bitmap.height, maxSide);

  // Already small enough and in a format the bucket accepts: upload the original bytes, no re-encoding.
  if (width === bitmap.width && height === bitmap.height && UPLOAD_MIMES.includes(file.type) && file.size <= MAX_UPLOAD_BYTES) {
    bitmap.close?.();
    return file;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not process this image.');
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  // Start with near-lossless quality and only step down if the bucket's size limit demands it.
  let blob: Blob | null = null;
  for (const quality of WEBP_QUALITIES) {
    blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
    if (!blob || blob.size <= MAX_UPLOAD_BYTES) break;
  }
  if (!blob) throw new Error('Could not process this image.');
  return blob;
};

// A teacher can upload at most this many pictures (the storage rule in Supabase enforces it too).
export const MAX_TEACHER_IMAGES = 400;

// What the storage service says when it refuses an upload, in words a teacher can act on.
export const friendlyUploadError = (message: string | undefined): string =>
  /row-level security|violates|policy|not authorized|unauthorized/i.test(message ?? '')
    ? `You have reached the limit of ${MAX_TEACHER_IMAGES} pictures, or your session ended. Remove pictures you no longer use, or sign in again.`
    : message || 'Upload failed. Try again.';

export const uploadTeacherImage = async (file: File, maxSide: number): Promise<string> => {
  const blob = await resizeImage(file, maxSide);
  const client = getSupabaseClient();
  const { data } = await client.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new Error('Sign in again to upload pictures.');

  // Browsers without WebP encoding hand back PNG; originals kept as-is may also be JPEG.
  const mime = UPLOAD_MIMES.includes(blob.type) ? blob.type : 'image/png';
  const path = buildTeacherImagePath(userId, mime);
  const { error } = await client.storage.from(TEACHER_IMAGE_BUCKET).upload(path, blob, { contentType: mime, upsert: false, cacheControl: '31536000' });
  if (error) throw new Error(friendlyUploadError(error.message));
  return publicTeacherImageUrl(path);
};
