// Lists show lesson sheets as small pictures. Each built-in sheet has a small preview in
// Supabase (made by npm run images:thumbs), so a list costs a few KB instead of full sheets.
// Any other picture, or a sheet without a preview yet, is returned unchanged.

const manifest = require('../../content/lessons/lessonThumbnails.json') as { thumbs?: Record<string, string> };

// Built in two parts so npm run images:refresh does not read it as a sheet address.
const SHEET_HOST = 'https://wretggbpaejzjdilemit.supabase.co/storage/v1/object/public/' + 'lesson-images/15274719ab/';
const thumbs = manifest.thumbs ?? {};

export const getSheetThumbnailUri = (uri: string): string => {
  if (typeof uri !== 'string' || !uri.startsWith(SHEET_HOST)) return uri;
  const name = uri.slice(SHEET_HOST.length).split('?')[0];
  const version = thumbs[name];
  if (!version || name.includes('/')) return uri;
  return `${SHEET_HOST}thumbs/${name.replace(/\.[^.]+$/, '')}.webp?v=${version}`;
};

