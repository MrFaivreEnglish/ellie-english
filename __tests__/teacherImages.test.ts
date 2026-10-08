jest.mock('../lib/config', () => ({
  teacherFeaturesEnabled: true,
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
}));
jest.mock('../features/account/accountStorage', () => ({
  getSupabaseClient: jest.fn(),
  getSignedInAccountAccessToken: jest.fn(() => Promise.resolve('token')),
}));

import {
  buildTeacherImagePath,
  extensionForMime,
  publicTeacherImageUrl,
  scaleToFit,
} from '../features/packs/teacherImages';
import { getLessonThumbnailSource } from '../features/vocabulary/vocabularyUtils';
import { fetchTeacherSpace, publishTeacherPack } from '../features/packs/teacherPackApi';

describe('teacher image paths', () => {
  it('puts every upload in a folder named after the teacher (the storage rule requires it)', () => {
    expect(buildTeacherImagePath('user-123', 'image/webp', 1700000000000, 'abc123')).toBe('user-123/1700000000000-abc123.webp');
  });

  it('picks the extension from the real image type', () => {
    expect(extensionForMime('image/webp')).toBe('webp');
    expect(extensionForMime('image/jpeg')).toBe('jpg');
    expect(extensionForMime('image/png')).toBe('png');
  });

  it('builds the public address students load', () => {
    expect(publicTeacherImageUrl('u/1.webp')).toBe('https://example.supabase.co/storage/v1/object/public/teacher-images/u/1.webp');
  });
});

describe('scaleToFit', () => {
  it('never enlarges a small picture', () => {
    expect(scaleToFit(300, 200, 640)).toEqual({ width: 300, height: 200 });
  });

  it('shrinks the longest side and keeps the proportions', () => {
    expect(scaleToFit(3200, 1600, 1600)).toEqual({ width: 1600, height: 800 });
    expect(scaleToFit(1200, 4800, 1600)).toEqual({ width: 400, height: 1600 });
  });

  it('never returns a zero size', () => {
    expect(scaleToFit(10000, 1, 100)).toEqual({ width: 100, height: 1 });
  });
});

describe('student card picture', () => {
  it("uses a teacher's uploaded card picture", () => {
    expect(getLessonThumbnailSource({ title: 'Veg', thumbnailUrl: ' https://x.y/a.webp ' })).toEqual({ uri: 'https://x.y/a.webp' });
  });

  it('keeps bundled thumbnails first, so your own lessons are unchanged', () => {
    expect(getLessonThumbnailSource({ title: 'Colours', thumbnail: 7, thumbnailUrl: 'https://x.y/a.webp' })).toBe(7);
  });

  it('falls back as before when there is no picture', () => {
    expect(getLessonThumbnailSource({ title: 'Not a real lesson title', thumbnailUrl: '' })).toBeUndefined();
  });
});

describe('pictures travel with the lesson', () => {
  const calls: any[] = [];
  beforeEach(() => {
    calls.length = 0;
  });

  it('sends both pictures when publishing', async () => {
    (globalThis as any).fetch = jest.fn((_url: string, init: any) => {
      calls.push(JSON.parse(init.body));
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ version: 2, publishedAt: 'x' }) });
    });
    await publishTeacherPack({
      code: 'A', name: 'n', welcome: '', showCredit: true, creditName: '', libraryIds: [], hiddenGrammarTopics: [], hiddenGrammarLessons: [], chapters: [],
      lessons: [{ id: 'pack-1', title: 'Veg', category: 'Class lessons', flashcards: [{ english: 'a', french: 'b' }], thumbnailUrl: 'https://x.y/t.webp', imageUrl: 'https://x.y/i.webp' }],
    });
    expect(calls[0].customVocabularyLessons[0]).toMatchObject({ thumbnailUrl: 'https://x.y/t.webp', imageUrl: 'https://x.y/i.webp' });
  });

  it('reads both pictures back, and tolerates lessons saved before pictures existed', async () => {
    (globalThis as any).fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({
          isTeacher: true,
          packs: [{
            code: 'A', name: 'n', version: 2, publishedAt: 'x',
            payload: {
              customVocabularyLessons: [
                { id: 'p1', title: 'New', flashcards: [], thumbnailUrl: 'https://x.y/t.webp', imageUrl: 'https://x.y/i.webp' },
                { id: 'p2', title: 'Old', flashcards: [] },
              ],
            },
          }],
        }),
      })
    );
    const { packs } = await fetchTeacherSpace();
    expect(packs[0].lessons[0]).toMatchObject({ thumbnailUrl: 'https://x.y/t.webp', imageUrl: 'https://x.y/i.webp' });
    expect(packs[0].lessons[1]).toMatchObject({ thumbnailUrl: '', imageUrl: '' });
  });
});

describe('when an upload is refused', () => {
  const { friendlyUploadError, MAX_TEACHER_IMAGES } = require('../features/packs/teacherImages');

  it('explains the picture limit instead of showing a database message', () => {
    const message = friendlyUploadError('new row violates row-level security policy');
    expect(message).toContain(String(MAX_TEACHER_IMAGES));
    expect(message).not.toMatch(/row-level/i);
  });

  it('keeps any other message, and has one when there is none', () => {
    expect(friendlyUploadError('The object exceeded the maximum allowed size')).toBe('The object exceeded the maximum allowed size');
    expect(friendlyUploadError(undefined)).toBe('Upload failed. Try again.');
  });
});
