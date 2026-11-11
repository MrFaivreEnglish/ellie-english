import fs from 'fs';
import path from 'path';

const { planChapterEditPromotion } = require('../scripts/promoteLogic');

const file = (name: string, level: string, chapters: Array<[string, string]>, newline = '\n') => ({
  name,
  source: [
    "import type { ChapterCategory } from './lessonTypes';",
    '',
    'export const chapters: ChapterCategory = {',
    `  title: '${level}',`,
    "  icon: 'x',",
    '  lessons: [',
    ...chapters.map(([title, url]) => `    {${newline}      title: "${title}",${newline}      url: '${url}',${newline}    },`),
    '  ],',
    '};',
  ].join(newline),
});

const sixth = () => file('6eChapters.ts', '6e', [["Chapter 1 : That's me!", 'https://a.test/1'], ['Chapter 2', 'https://a.test/2']]);
const fifth = () => file('5eChapters.ts', '5e', [["Chapter 1 : That's me!", 'https://b.test/1']]);

describe('promoting a renamed or re-linked chapter that is already in the app', () => {
  it('writes the new title and link into the right level only', () => {
    const plan = planChapterEditPromotion({ "6e::Chapter 1 : That's me!": { title: 'Chapter 1 : Me', url: 'https://new.test/1' } }, [sixth(), fifth()]);
    expect(plan.files.map((f: any) => f.name)).toEqual(['6eChapters.ts']);
    expect(plan.files[0].source).toContain('title: "Chapter 1 : Me",');
    expect(plan.files[0].source).toContain("url: 'https://new.test/1',");
    expect(plan.files[0].source).toContain('Chapter 2');
    expect(plan.applied).toHaveLength(1);
  });

  it('leaves a level’s new name alone: it is not a chapter and stays an edit in the live row', () => {
    const plan = planChapterEditPromotion({ '6e::': { title: 'Sixième' } }, [sixth()]);
    expect(plan.files).toEqual([]);
    expect(plan.applied).toEqual([]);
    expect(plan.notFound).toEqual([]);
    expect(plan.ambiguous).toEqual([]);
  });

  it('changes only the link when only the link was edited', () => {
    const plan = planChapterEditPromotion({ '6e::Chapter 2': { url: 'https://new.test/2' } }, [sixth()]);
    expect(plan.files[0].source).toContain('title: "Chapter 2",');
    expect(plan.files[0].source).toContain("url: 'https://new.test/2',");
    expect(plan.applied[0]).toMatchObject({ title: '', url: 'https://new.test/2' });
  });

  it('does nothing the second time, once the title is in the file', () => {
    const edits = { "6e::Chapter 1 : That's me!": { title: 'Chapter 1 : Me', url: 'https://new.test/1' } };
    const first = planChapterEditPromotion(edits, [sixth()]);
    const second = planChapterEditPromotion(edits, [{ name: '6eChapters.ts', source: first.files[0].source }]);
    expect(second.files).toEqual([]);
    expect(second.unchanged).toHaveLength(1);
    expect(second.notFound).toEqual([]);
  });

  it('keeps Windows line endings and quotes inside a title', () => {
    const plan = planChapterEditPromotion({ '6e::Chapter 2': { title: 'It\'s "Two"' } }, [file('6eChapters.ts', '6e', [['Chapter 2', 'https://a.test/2']], '\r\n')]);
    expect(plan.files[0].source).toContain('title: "It\'s \\"Two\\"",\r\n');
    expect(plan.files[0].source.replace(/\r\n/g, '')).not.toContain('\n');
  });

  it('refuses a link that is not a web address and ignores edits with nothing to copy', () => {
    const plan = planChapterEditPromotion(
      { '6e::Chapter 2': { url: "javascript:alert(1)" }, '6e::Chapter 1 : That\'s me!': { hidden: true, appLinks: [] } },
      [sixth()]
    );
    expect(plan.files).toEqual([]);
    expect(plan.applied).toEqual([]);
  });

  it('says so when a chapter or level cannot be found', () => {
    const plan = planChapterEditPromotion({ '6e::Gone': { title: 'X' }, '9e::Chapter 2': { title: 'Y' } }, [sixth()]);
    expect(plan.notFound).toEqual(['6e  Gone', '9e  Chapter 2']);
    expect(plan.files).toEqual([]);
  });

  it('skips a title used twice in the same level instead of guessing', () => {
    const twice = file('6eChapters.ts', '6e', [['Same', 'https://a.test/1'], ['Same', 'https://a.test/2']]);
    const plan = planChapterEditPromotion({ '6e::Same': { title: 'Other' } }, [twice]);
    expect(plan.ambiguous).toEqual(['6e  Same']);
    expect(plan.files).toEqual([]);
  });

  it('finds every chapter of the real app', () => {
    const dir = path.join(__dirname, '../content/lessons');
    const files = fs
      .readdirSync(dir)
      .filter((name) => /Chapters\.ts$/.test(name))
      .map((name) => ({ name, source: fs.readFileSync(path.join(dir, name), 'utf8') }));
    const edits: Record<string, { url: string }> = {};
    files.forEach((f) => {
      const level = (f.source.match(/ChapterCategory\s*=\s*\{\s*title:\s*['"]([^'"]+)['"]/) || [])[1];
      for (const m of f.source.matchAll(/^[ \t]*title:[ \t]*(?:'((?:\\.|[^'\\\n])*)'|"((?:\\.|[^"\\\n])*)")(?=,[ \t]*\r?\n[ \t]*url:)/gm)) {
        edits[`${level}::${(m[1] ?? m[2]).replace(/\\(.)/g, '$1').trim()}`] = { url: 'https://example.test/' };
      }
    });
    const plan = planChapterEditPromotion(edits, files);
    expect(Object.keys(edits).length).toBeGreaterThan(40);
    expect(plan.notFound).toEqual([]);
    expect(plan.ambiguous).toEqual([]);
    expect(plan.applied).toHaveLength(Object.keys(edits).length);
  });
});
