import { getSheetThumbnailUri } from '../features/shared/lessonSheetThumbnail';

const manifest = require('../content/lessons/lessonThumbnails.json') as { thumbs: Record<string, string> };
const HOST = 'https://wretggbpaejzjdilemit.supabase.co/storage/v1/object/public/lesson-images/15274719ab/';

describe('getSheetThumbnailUri', () => {
  it('points a built-in sheet at its small preview, keeping the preview version', () => {
    const [name, version] = Object.entries(manifest.thumbs)[0];
    expect(getSheetThumbnailUri(`${HOST}${name}?v=abc`)).toBe(
      `${HOST}thumbs/${name.replace(/\.[^.]+$/, '')}.webp?v=${version}`,
    );
  });

  it('keeps spaces encoded in sheet names', () => {
    const name = Object.keys(manifest.thumbs).find((key) => key.includes('%20'));
    if (!name) return;
    expect(getSheetThumbnailUri(HOST + name)).toContain(`thumbs/${name.replace(/\.[^.]+$/, '')}.webp`);
  });

  it('leaves other pictures and sheets without a preview unchanged', () => {
    const others = [
      'https://example.com/picture.webp',
      `${HOST}not-a-real-sheet.webp`,
      `${HOST}thumbs/animals.webp`,
      'https://wretggbpaejzjdilemit.supabase.co/storage/v1/object/public/teacher-images/abc.webp',
    ];
    others.forEach((uri) => expect(getSheetThumbnailUri(uri)).toBe(uri));
  });
});
