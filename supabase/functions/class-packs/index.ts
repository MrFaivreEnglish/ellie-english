import { createClient } from 'npm:@supabase/supabase-js@2';

const PACKS_TABLE = 'class_packs';
const TEACHERS_TABLE = 'class_pack_teachers';
const ADMIN_TABLE = 'admin_content_publishers';
const DAILY_TABLE = 'class_pack_daily';
const ORIGINAL_DAILY_TABLE = 'original_daily';
const LIVE_TABLE = 'published_admin_content';
const MAX_LIVE_ITEMS = 1000;
const PROFILES_TABLE = 'student_profiles';
const STATS_DAYS = 14;
const HISTORY_DAYS = 800;
const MAX_PACKS_PER_TEACHER = 5;
const MAX_LIBRARY_IDS = 500;
const MAX_CUSTOM_LESSONS = 200;
const MAX_CHAPTERS = 300;
const MAX_HIDDEN_TOPICS = 100;
const MAX_HIDDEN_GRAMMAR_LESSONS = 400;
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_DIGITS = '23456789';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

const jsonResponse = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const asTrimmedString = (value: unknown, fallback = '') =>
  typeof value === 'string' ? value.trim() : fallback;

const asHttpsUrl = (value: unknown) => {
  const url = asTrimmedString(value);
  return /^https:\/\/\S+$/i.test(url) && url.length <= 500 ? url : '';
};

const pick = (alphabet: string, count: number) => {
  const bytes = crypto.getRandomValues(new Uint8Array(count));
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
};

const makeCode = () => `${pick(CODE_LETTERS, 4)}-${pick(CODE_DIGITS, 2)}`;

const normalizeVocabLesson = (raw: any, now: string, defaultCategory = 'Class lessons') => {
  const id = asTrimmedString(raw?.id);
  const title = asTrimmedString(raw?.title);
  const flashcards = Array.isArray(raw?.flashcards)
    ? raw.flashcards
        .map((word: any) => {
          const group = asTrimmedString(word?.group).slice(0, 60);
          return {
            english: asTrimmedString(word?.english),
            french: asTrimmedString(word?.french),
            ...(group ? { group } : {}),
          };
        })
        .filter((word: { english: string; french: string }) => word.english && word.french)
        .slice(0, 2000)
    : [];
  if (!id || id.length > 64 || !title || title.length > 120 || flashcards.length === 0) return null;
  const difficulty = [1, 2, 3].includes(Number(raw?.difficulty)) ? Number(raw.difficulty) : 0;

  return {
    id,
    title,
    description: asTrimmedString(raw?.description).slice(0, 300),
    imageUrl: asHttpsUrl(raw?.imageUrl),
    thumbnailUrl: asHttpsUrl(raw?.thumbnailUrl),
    category: asTrimmedString(raw?.category).slice(0, 60) || defaultCategory,
    flashcards,
    ...(difficulty ? { difficulty } : {}),
    isCustom: true,
    createdAt: typeof raw?.createdAt === 'string' && !Number.isNaN(Date.parse(raw.createdAt)) ? raw.createdAt : now,
    updatedAt: now,
  };
};

const MAX_APP_LINKS = 12;
const normalizeAppLinks = (raw: unknown) => {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const links: Array<{ target: string; lessonTitle: string; lessonId?: string }> = [];
  for (const item of raw) {
    const link = normalizeAppLink(item, true);
    if (!link) continue;
    const key = `${link.target}:${link.lessonId ?? link.lessonTitle.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    links.push(link);
  }
  return links.slice(0, MAX_APP_LINKS);
};

const normalizeAppLink = (raw: unknown, allowGrammar = false) => {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as { target?: unknown; lessonTitle?: unknown; lessonId?: unknown };
  const target = value.target === 'vocabulary' || (allowGrammar && value.target === 'grammar') ? value.target : null;
  if (!target) return null;
  const lessonTitle = asTrimmedString(value.lessonTitle);
  const lessonId = asTrimmedString(value.lessonId);
  if (!lessonTitle && !lessonId) return null;
  return { target, lessonTitle, ...(lessonId ? { lessonId } : {}) };
};

const asIcon = (value: unknown, fallback: string) => {
  const icon = asTrimmedString(value);
  return icon && icon.length <= 8 ? icon : fallback;
};
const asColor = (value: unknown, fallback: string) => {
  const color = asTrimmedString(value);
  return /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : fallback;
};

const normalizeChapter = (raw: any, now: string, owner = false) => {
  const id = asTrimmedString(raw?.id);
  const categoryTitle = asTrimmedString(raw?.categoryTitle);
  const title = asTrimmedString(raw?.title);
  const url = asTrimmedString(raw?.url);
  const appLinks = normalizeAppLinks(raw?.appLinks);
  const legacyLink = normalizeAppLink(raw?.appLink, true);
  if (legacyLink && appLinks.length === 0) appLinks.push(legacyLink);
  if (!id || id.length > 64 || !categoryTitle || categoryTitle.length > 60 || !title || title.length > 120) return null;
  if (!url && appLinks.length === 0) return null;
  if (url && !/^https?:\/\//i.test(url)) return null;

  return {
    id,
    categoryTitle,
    categoryIcon: owner ? asIcon(raw?.categoryIcon, '📚') : '📚',
    categoryColor: owner ? asColor(raw?.categoryColor, '#1671B6') : '#1671B6',
    title,
    url,
    ...(appLinks.length ? { appLinks } : {}),
    ...(!url && appLinks.length ? { appLink: appLinks[0] } : {}),
    position: Number.isInteger(Number(raw?.position)) ? Math.min(Math.max(Number(raw.position), 0), 999) : 0,
    isCustom: true,
    createdAt: typeof raw?.createdAt === 'string' && !Number.isNaN(Date.parse(raw.createdAt)) ? raw.createdAt : now,
    updatedAt: now,
  };
};

const normalizeUsername = (value: string) =>
  value.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '').replace(/[^a-z0-9._-]/g, '');

const legacyUsername = (value: string) =>
  value.trim().toLowerCase().replace(/\s+/g, '').replace(/[^a-z0-9._-]/g, '');

const NAME_RULES_TABLE = 'student_name_rules';
const NAME_RULE_KINDS = ['part', 'exact', 'allow'];

// Same folding as features/account/nameFilter.ts: rule words are stored as plain letters.
const cleanNameRuleWord = (value: string) =>
  value
    .replace(/[œŒ]/g, 'oe')
    .replace(/[æÆ]/g, 'ae')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[0@]/g, 'o')
    .replace(/[1!|]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/[5$]/g, 's')
    .replace(/7/g, 't')
    .replace(/[^a-z]/g, '');

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

const stampLessonOrder = (lessons: any[], now: string) => {
  const publishTime = Date.parse(now);
  lessons.forEach((lesson, index) => {
    lesson.updatedAt = new Date(publishTime - (lessons.length - 1 - index) * 1000).toISOString();
  });
};

const buildDailySeries = (rows: Array<{ day: string; opens: number; account_opens?: number }>, withAccounts = false) => {
  const byDay = new Map(rows.map((row) => [row.day, row]));
  const series: Array<{ day: string; opens: number; accounts?: number }> = [];
  for (let offset = STATS_DAYS - 1; offset >= 0; offset -= 1) {
    const day = isoDay(new Date(Date.now() - offset * 86400000));
    const row = byDay.get(day);
    const opens = Number(row?.opens) || 0;
    series.push(
      withAccounts ? { day, opens, accounts: Math.min(opens, Number(row?.account_opens) || 0) } : { day, opens }
    );
  }
  return series;
};

const EDIT_LIMITS = { entries: 600, id: 160, title: 120, description: 300, url: 500, appLinks: 12, words: 2000, group: 60, category: 60, position: 999 };

const limitText = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const editHttps = (value: unknown) => {
  const url = limitText(value, EDIT_LIMITS.url);
  return /^https:\/\/\S+$/i.test(url) ? url : '';
};
const editWebUrl = (value: unknown) => {
  const url = limitText(value, EDIT_LIMITS.url);
  return /^https?:\/\/\S+$/i.test(url) ? url : '';
};
const editEntries = (raw: unknown): Array<[string, any]> =>
  raw && typeof raw === 'object' && !Array.isArray(raw)
    ? Object.entries(raw as Record<string, unknown>)
        .filter(([id]) => id.length > 0 && id.length <= EDIT_LIMITS.id)
        .slice(0, EDIT_LIMITS.entries)
    : [];

const parseEditLink = (raw: any) => {
  const target = raw?.target === 'vocabulary' || raw?.target === 'grammar' ? raw.target : null;
  const lessonTitle = limitText(raw?.lessonTitle, EDIT_LIMITS.title);
  const lessonId = limitText(raw?.lessonId, 64);
  if (!target || (!lessonTitle && !lessonId)) return null;
  return { target, lessonTitle, ...(lessonId ? { lessonId } : {}) };
};

const parseChapterEdits = (raw: unknown) => {
  const result: Record<string, any> = {};
  editEntries(raw).forEach(([id, value]) => {
    const edit: Record<string, unknown> = {};
    if (value?.hidden === true) edit.hidden = true;
    const title = limitText(value?.title, EDIT_LIMITS.title);
    if (title) edit.title = title;
    const url = editWebUrl(value?.url);
    if (url) edit.url = url;
    if (Array.isArray(value?.appLinks)) {
      const seen = new Set<string>();
      edit.appLinks = value.appLinks
        .map(parseEditLink)
        .filter((link: any) => {
          if (!link) return false;
          const key = `${link.target}:${link.lessonId ?? link.lessonTitle}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .slice(0, EDIT_LIMITS.appLinks);
    }
    const position = parseEditPosition(value?.position);
    if (position) edit.position = position;
    if (Object.keys(edit).length) result[id] = edit;
  });
  return result;
};

const parseEditWords = (raw: unknown) =>
  (Array.isArray(raw) ? raw : [])
    .slice(0, EDIT_LIMITS.words)
    .map((word: any) => {
      const group = limitText(word?.group, EDIT_LIMITS.group);
      return { english: limitText(word?.english, 200), french: limitText(word?.french, 200), ...(group ? { group } : {}) };
    })
    .filter((word: { english: string; french: string }) => word.english && word.french);

const parseEditPosition = (value: unknown) => {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= EDIT_LIMITS.position ? n : 0;
};

const parseLessonEdits = (raw: any) => {
  const vocabulary: Record<string, any> = {};
  const grammar: Record<string, any> = {};

  editEntries(raw?.vocabulary).forEach(([id, value]) => {
    const edit: Record<string, unknown> = {};
    if (value?.hidden === true) edit.hidden = true;
    if (value?.erased === true) {
      edit.erased = true;
      edit.hidden = true;
    }
    if (value?.ownerOnly === true) edit.ownerOnly = true;
    const title = limitText(value?.title, EDIT_LIMITS.title);
    if (title) edit.title = title;
    const description = limitText(value?.description, EDIT_LIMITS.description);
    if (description) edit.description = description;
    const imageUrl = editHttps(value?.imageUrl);
    if (imageUrl) edit.imageUrl = imageUrl;
    const thumbnailUrl = editHttps(value?.thumbnailUrl);
    if (thumbnailUrl) edit.thumbnailUrl = thumbnailUrl;
    if ([1, 2, 3].includes(Number(value?.difficulty))) edit.difficulty = Number(value.difficulty);
    const flashcards = parseEditWords(value?.flashcards);
    if (flashcards.length) edit.flashcards = flashcards;
    const category = limitText(value?.category, EDIT_LIMITS.category);
    if (category) edit.category = category;
    const position = parseEditPosition(value?.position);
    if (position) edit.position = position;
    if (Object.keys(edit).length) vocabulary[id] = edit;
  });

  editEntries(raw?.grammar).forEach(([id, value]) => {
    const edit: Record<string, unknown> = {};
    if (value?.hidden === true) edit.hidden = true;
    if (value?.erased === true) {
      edit.erased = true;
      edit.hidden = true;
    }
    if (value?.ownerOnly === true) edit.ownerOnly = true;
    const title = limitText(value?.title, EDIT_LIMITS.title);
    if (title) edit.title = title;
    const description = limitText(value?.description, EDIT_LIMITS.description);
    if (description) edit.description = description;
    const imageUrl = editHttps(value?.imageUrl);
    if (imageUrl) edit.imageUrl = imageUrl;
    const level = limitText(value?.level, EDIT_LIMITS.category);
    const topic = limitText(value?.topic, EDIT_LIMITS.category);
    if (level && topic) {
      edit.level = level;
      edit.topic = topic;
    }
    const position = parseEditPosition(value?.position);
    if (position) edit.position = position;
    if (Object.keys(edit).length) grammar[id] = edit;
  });

  return { vocabulary, grammar };
};

const GRAMMAR_LEVELS = ['🌱 Essentials', '🌿 Developing', '🌳 Growing strong'];
const GRAMMAR_LIMITS = { title: 120, description: 300, topic: 60, url: 500, cards: 20, text: 600, columns: 4, rows: 20, cells: 4, examples: 20, exercises: 80, options: 8, words: 40, lessons: 200 };
const GRAMMAR_ACCENTS = ['blue', 'coral', 'amber', 'teal', 'green'];
const NOUN_PHRASE_STARTERS = new Set(['a', 'an', 'the', 'my', 'your', 'his', 'her', 'our', 'their', 'this', 'that', 'these', 'those']);

const normalizeAnswerText = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+'s\b/g, "'s")
    .replace(/\s+([.,!?;:])/g, '$1')
    .replace(/[.!?]+$/g, '');

const tokenizeAnswer = (answer: string) => {
  const raw = answer.trim().split(/\s+/).filter(Boolean);
  const grouped: string[] = [];
  for (let index = 0; index < raw.length; index += 1) {
    const token = raw[index];
    const bare = token.replace(/^[^\w']+|[^\w']+$/g, '').toLowerCase();
    if (NOUN_PHRASE_STARTERS.has(bare) && raw[index + 1]) {
      grouped.push(`${token} ${raw[index + 1]}`);
      index += 1;
    } else {
      grouped.push(token);
    }
  }
  return grouped;
};

const wordBankCoversAnswer = (answer: string, wordBank: string[]) => {
  const available = new Map<string, number>();
  wordBank.forEach((word) => {
    const key = normalizeAnswerText(word);
    available.set(key, (available.get(key) ?? 0) + 1);
  });
  return tokenizeAnswer(answer).every((token) => {
    const key = normalizeAnswerText(token);
    const left = available.get(key) ?? 0;
    if (left <= 0) return false;
    available.set(key, left - 1);
    return true;
  });
};

const normalizeGrammarQuiz = (value: any) => {
  const question = limitText(value?.question, GRAMMAR_LIMITS.text);
  if (!question) return null;
  if (typeof value?.answer === 'boolean') return { question, answer: value.answer };
  const answer = limitText(value?.answer, GRAMMAR_LIMITS.text);
  if (!answer) return null;
  const options = (Array.isArray(value?.options) ? value.options : []).map((option: unknown) => limitText(option, GRAMMAR_LIMITS.text)).filter(Boolean);
  const unique = options.filter((option: string, index: number) => options.indexOf(option) === index).slice(0, GRAMMAR_LIMITS.options);
  if (unique.length >= 2) {
    return unique.some((option: string) => normalizeAnswerText(option) === normalizeAnswerText(answer)) ? { question, answer, options: unique } : null;
  }
  return question.includes('___') ? { question, answer, type: 'fill' } : null;
};

const normalizeGrammarTranslate = (value: any) => {
  const prompt = limitText(value?.prompt, GRAMMAR_LIMITS.text);
  const answer = limitText(value?.answer, GRAMMAR_LIMITS.text);
  if (!prompt || !answer) return null;
  const wordBank = (Array.isArray(value?.wordBank) ? value.wordBank : [])
    .map((word: unknown) => limitText(word, 80))
    .filter(Boolean)
    .slice(0, GRAMMAR_LIMITS.words);
  return {
    type: 'translate',
    question: 'Translate into English.',
    prompt,
    answer,
    ...(wordBank.length && wordBankCoversAnswer(answer, wordBank) ? { wordBank } : {}),
  };
};

const normalizeGrammarRow = (raw: unknown): string | string[] => {
  if (!Array.isArray(raw)) return limitText(raw, GRAMMAR_LIMITS.text);
  const cells = raw.map((cell) => limitText(cell, GRAMMAR_LIMITS.text)).filter(Boolean).slice(0, GRAMMAR_LIMITS.cells);
  return cells.length > 1 ? cells : cells[0] ?? '';
};

const GRAMMAR_REORDER_QUESTION = 'Put the words in order.';

const joinReorderWords = (words: string[]) => words.join(' ').replace(/ +('s)(?=[\s.,!?;:]|$)/gi, '$1');

const normalizeGrammarReorder = (value: any) => {
  const words = (Array.isArray(value?.words) ? value.words : [])
    .map((word: unknown) => limitText(word, 80))
    .filter(Boolean)
    .slice(0, GRAMMAR_LIMITS.words);
  if (words.length < 2) return null;
  return { type: 'reorder', question: GRAMMAR_REORDER_QUESTION, words, answer: joinReorderWords(words) };
};

const normalizeGrammarCard = (value: any) => {
  if (!value || typeof value !== 'object') return null;
  const accent = (raw: unknown) => (GRAMMAR_ACCENTS.includes(raw as string) ? raw : 'blue');
  const card: Record<string, unknown> = {};
  const eyebrow = limitText(value.eyebrow, GRAMMAR_LIMITS.text);
  const paragraph = limitText(value.paragraph, GRAMMAR_LIMITS.text);
  const tip = limitText(value.tip, GRAMMAR_LIMITS.text);
  if (eyebrow) card.eyebrow = eyebrow;
  if (paragraph) card.paragraph = paragraph;
  if (tip) card.tip = tip;

  const columns = (Array.isArray(value.columns) ? value.columns : [])
    .slice(0, GRAMMAR_LIMITS.columns)
    .map((column: any) => ({
      label: limitText(column?.label, GRAMMAR_LIMITS.text),
      accent: accent(column?.accent),
      rows: (Array.isArray(column?.rows) ? column.rows : []).map(normalizeGrammarRow).filter((row: string | string[]) => row.length > 0).slice(0, GRAMMAR_LIMITS.rows),
    }))
    .filter((column: { rows: unknown[] }) => column.rows.length > 0);
  if (columns.length) card.columns = columns;

  const examples = (Array.isArray(value.examples) ? value.examples : [])
    .slice(0, GRAMMAR_LIMITS.examples)
    .map((example: any) => ({
      en: limitText(example?.en, GRAMMAR_LIMITS.text),
      fr: limitText(example?.fr, GRAMMAR_LIMITS.text),
      ...(example?.correct === false ? { correct: false } : {}),
    }))
    .filter((example: { en: string }) => example.en);
  if (examples.length) card.examples = examples;

  const subsections = (Array.isArray(value.subsections) ? value.subsections : [])
    .slice(0, GRAMMAR_LIMITS.columns)
    .map((section: any) => ({
      text: limitText(section?.text, GRAMMAR_LIMITS.text),
      accent: accent(section?.accent),
      rows: (Array.isArray(section?.rows) ? section.rows : []).map((row: unknown) => limitText(row, GRAMMAR_LIMITS.text)).filter(Boolean).slice(0, GRAMMAR_LIMITS.rows),
    }))
    .filter((section: { text: string }) => section.text);
  if (subsections.length) card.subsections = subsections;

  return Object.keys(card).length ? card : null;
};

const normalizeGrammarLesson = (raw: any, now: string) => {
  const id = limitText(raw?.id, 64);
  const title = limitText(raw?.title, GRAMMAR_LIMITS.title);
  if (!id || !title) return null;

  const cards = (Array.isArray(raw?.cards) ? raw.cards : []).slice(0, GRAMMAR_LIMITS.cards).map(normalizeGrammarCard).filter(Boolean);
  const exercises = (Array.isArray(raw?.exercises) ? raw.exercises : []).slice(0, GRAMMAR_LIMITS.exercises).map(normalizeGrammarQuiz).filter(Boolean);
  const translateExercises = (Array.isArray(raw?.translateExercises) ? raw.translateExercises : [])
    .slice(0, GRAMMAR_LIMITS.exercises)
    .map(normalizeGrammarTranslate)
    .filter(Boolean);
  const reorderExercises = (Array.isArray(raw?.reorderExercises) ? raw.reorderExercises : [])
    .slice(0, GRAMMAR_LIMITS.exercises)
    .map(normalizeGrammarReorder)
    .filter(Boolean);
  if (!cards.length && !exercises.length && !translateExercises.length && !reorderExercises.length) return null;

  return {
    id,
    title,
    description: limitText(raw?.description, GRAMMAR_LIMITS.description),
    imageUrl: editHttps(raw?.imageUrl),
    level: GRAMMAR_LEVELS.includes(raw?.level) ? raw.level : GRAMMAR_LEVELS[0],
    topic: limitText(raw?.topic, GRAMMAR_LIMITS.topic) || 'My lessons',
    reorder: raw?.reorder === true,
    cards,
    exercises,
    reorderExercises,
    translateExercises,
    ...(raw?.hideFill === true ? { hideFill: true } : {}),
    isCustom: true,
    createdAt: typeof raw?.createdAt === 'string' && !Number.isNaN(Date.parse(raw.createdAt)) ? raw.createdAt : now,
    updatedAt: now,
  };
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'GET' && request.method !== 'POST') {
    return jsonResponse({ error: 'Use GET or POST.' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse({ error: 'Supabase credentials are not configured.' }, 500);
  }

  const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return jsonResponse({ error: 'Sign in with your teacher account.' }, 401);

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return jsonResponse({ error: 'Your session is invalid or expired.' }, 401);
  const userId = authData.user.id;

  const db = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const [teacherLookup, { data: admin }] = await Promise.all([
    db.from(TEACHERS_TABLE).select('user_id,suspended,blocked').eq('user_id', userId).maybeSingle(),
    db.from(ADMIN_TABLE).select('user_id').eq('user_id', userId).maybeSingle(),
  ]);
  let teacher: { user_id: string; suspended?: boolean; blocked?: boolean } | null = teacherLookup.data;
  let teacherError = teacherLookup.error;
  if (teacherError && (teacherError.code === '42703' || /suspended|blocked/i.test(teacherError.message ?? ''))) {
    const retry = await db.from(TEACHERS_TABLE).select('user_id').eq('user_id', userId).maybeSingle();
    teacher = retry.data;
    teacherError = retry.error;
  }
  if (teacherError) return jsonResponse({ error: 'Teacher access is not configured yet.' }, 500);
  const isAdmin = !!admin;
  const isBlocked = !!teacher?.blocked && !isAdmin;
  const isSuspended = !!teacher?.suspended && !isBlocked && !isAdmin;
  const isTeacher = (!!teacher && !isSuspended && !isBlocked) || isAdmin;

  if (request.method === 'GET') {
    if (isSuspended) return jsonResponse({ isTeacher: false, isAdmin: false, suspended: true, packs: [], stats: [] });
    if (!isTeacher) return jsonResponse({ isTeacher: false, isAdmin, suspended: false, packs: [], stats: [] });
    const { data: packs, error } = await db
      .from(PACKS_TABLE)
      .select('code,name,version,payload,published_at')
      .eq('owner_id', userId)
      .order('created_at', { ascending: true });
    if (error) return jsonResponse({ error: 'Could not load your classes.' }, 500);

    let dailyRows: Array<{ day: string; opens: number }> = [];
    if (packs && packs.length) {
      const since = isoDay(new Date(Date.now() - (STATS_DAYS - 1) * 86400000));
      const { data: daily } = await db.from(DAILY_TABLE).select('day,opens').eq('code', packs[0].code).gte('day', since);
      dailyRows = daily ?? [];
    }

    return jsonResponse({
      isTeacher: true,
      isAdmin,
      suspended: false,
      stats: buildDailySeries(dailyRows),
      packs: (packs ?? []).map((pack: any) => ({
        code: pack.code,
        name: pack.name,
        version: Number(pack.version),
        publishedAt: pack.published_at,
        payload: pack.payload,
      })),
    });
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Send a JSON body.' }, 400);
  }

  if (body?.action === 'register') {
    if (isTeacher) return jsonResponse({ isTeacher: true });
    if (isSuspended) return jsonResponse({ error: 'Your access is paused. Contact the owner.' }, 403);
    if (isBlocked) return jsonResponse({ error: 'This account cannot have teacher access.' }, 403);
    if (Deno.env.get('CLASS_PACKS_OPEN_SIGNUP') === 'false') {
      return jsonResponse({ error: 'Teacher sign-up is closed for now. Ask for access.' }, 403);
    }
    // Only teachers given the code can sign up; without it set, sign-up stays open to anyone.
    const signupCode = (Deno.env.get('CLASS_PACKS_SIGNUP_CODE') ?? '').trim().toLowerCase();
    if (signupCode && asTrimmedString(body?.signupCode).toLowerCase() !== signupCode) {
      return jsonResponse({ error: 'That teacher code is not right. Ask the owner of Ellie for it.' }, 403);
    }
    if (body?.acceptTerms !== true) {
      return jsonResponse({ error: 'Accept the rules to continue.' }, 400);
    }
    const { error } = await db.from(TEACHERS_TABLE).upsert({ user_id: userId }, { onConflict: 'user_id' });
    if (error) return jsonResponse({ error: 'Could not enable your teacher access. Try again.' }, 500);
    return jsonResponse({ isTeacher: true });
  }

  if (typeof body?.action === 'string' && body.action.startsWith('admin-')) {
    if (!isAdmin) return jsonResponse({ error: 'Only the owner can do this.' }, 403);

    if (body.action === 'admin-list') {
      const { data: rows, error: rowsError } = await db
        .from(TEACHERS_TABLE)
        .select('user_id,suspended,created_at')
        .eq('blocked', false);
      if (rowsError) return jsonResponse({ error: 'Could not load the teachers.' }, 500);
      const ids = (rows ?? []).map((row: any) => row.user_id);
      if (ids.length === 0) return jsonResponse({ teachers: [] });

      const since = isoDay(new Date(Date.now() - (STATS_DAYS - 1) * 86400000));
      const weekStart = isoDay(new Date(Date.now() - 6 * 86400000));
      const [{ data: profiles }, { data: packs }, { data: daily }] = await Promise.all([
        db.from(PROFILES_TABLE).select('id,username').in('id', ids),
        db.from(PACKS_TABLE).select('code,name,owner_id,version,payload,published_at').in('owner_id', ids),
        db.from(DAILY_TABLE).select('code,day,opens').gte('day', since),
      ]);
      const usernames = new Map((profiles ?? []).map((profile: any) => [profile.id, profile.username ?? '']));
      const opensByCode = new Map<string, number>();
      const daysByCode = new Map<string, Array<{ day: string; opens: number }>>();
      (daily ?? []).forEach((row: any) => {
        if (row.day >= weekStart) opensByCode.set(row.code, (opensByCode.get(row.code) ?? 0) + (Number(row.opens) || 0));
        daysByCode.set(row.code, [...(daysByCode.get(row.code) ?? []), row]);
      });
      const packByOwner = new Map((packs ?? []).map((pack: any) => [pack.owner_id, pack]));

      return jsonResponse({
        teachers: (rows ?? []).map((row: any) => {
          const pack: any = packByOwner.get(row.user_id);
          const payload = pack?.payload ?? {};
          return {
            userId: row.user_id,
            username: usernames.get(row.user_id) ?? '',
            suspended: !!row.suspended,
            createdAt: row.created_at,
            isYou: row.user_id === userId,
            opens7d: pack ? opensByCode.get(pack.code) ?? 0 : 0,
            stats: buildDailySeries(pack ? daysByCode.get(pack.code) ?? [] : []),
            pack: pack
              ? {
                  code: pack.code,
                  name: pack.name,
                  version: Number(pack.version),
                  publishedAt: pack.published_at,
                  libraryCount: Array.isArray(payload.libraryVocabIds) ? payload.libraryVocabIds.length : 0,
                  lessonCount: Array.isArray(payload.customVocabularyLessons) ? payload.customVocabularyLessons.length : 0,
                  chapterCount: Array.isArray(payload.customChapters) ? payload.customChapters.length : 0,
                }
              : null,
          };
        }),
      });
    }

    if (body.action === 'admin-live-get') {
      const { data: live, error: liveError } = await db.from(LIVE_TABLE).select('version,payload,published_at').eq('id', 'live').maybeSingle();
      if (liveError) return jsonResponse({ error: 'Could not load the original Ellie.' }, 500);
      const payload: any = live?.payload ?? {};
      const since = isoDay(new Date(Date.now() - (STATS_DAYS - 1) * 86400000));
      let { data: daily, error: dailyError } = await db.from(ORIGINAL_DAILY_TABLE).select('day,opens,account_opens').gte('day', since);
      if (dailyError) {
        ({ data: daily } = await db.from(ORIGINAL_DAILY_TABLE).select('day,opens').gte('day', since));
      }
      return jsonResponse({
        version: Number(live?.version ?? 0),
        publishedAt: live?.published_at ?? '',
        stats: buildDailySeries(daily ?? [], !dailyError),
        customVocabularyLessons: Array.isArray(payload.customVocabularyLessons) ? payload.customVocabularyLessons : [],
        customChapters: Array.isArray(payload.customChapters) ? payload.customChapters : [],
        customGrammarLessons: Array.isArray(payload.customGrammarLessons) ? payload.customGrammarLessons : [],
        chapterEdits: parseChapterEdits(payload.chapterEdits),
        lessonEdits: parseLessonEdits(payload.lessonEdits),
      });
    }

    if (body.action === 'admin-original-history') {
      let { data: rows, error: rowsError } = await db
        .from(ORIGINAL_DAILY_TABLE)
        .select('day,opens,account_opens')
        .order('day', { ascending: false })
        .limit(HISTORY_DAYS);
      const withAccounts = !rowsError;
      if (rowsError) {
        ({ data: rows, error: rowsError } = await db
          .from(ORIGINAL_DAILY_TABLE)
          .select('day,opens')
          .order('day', { ascending: false })
          .limit(HISTORY_DAYS));
      }
      if (rowsError) return jsonResponse({ error: 'Could not load the history.' }, 500);
      return jsonResponse({
        days: (rows ?? []).map((row: any) => {
          const opens = Number(row.opens) || 0;
          return withAccounts
            ? { day: String(row.day), opens, accounts: Math.min(opens, Number(row.account_opens) || 0) }
            : { day: String(row.day), opens };
        }),
      });
    }

    if (body.action === 'admin-live-publish') {
      const rawLessons = Array.isArray(body?.customVocabularyLessons) ? body.customVocabularyLessons : [];
      const rawChapters = Array.isArray(body?.customChapters) ? body.customChapters : [];
      if (rawLessons.length > MAX_LIVE_ITEMS || rawChapters.length > MAX_LIVE_ITEMS) {
        return jsonResponse({ error: 'The content is too large.' }, 400);
      }

      const { data: current, error: currentError } = await db.from(LIVE_TABLE).select('version,payload').eq('id', 'live').maybeSingle();
      if (currentError) return jsonResponse({ error: 'Could not load the original Ellie.' }, 500);
      const currentVersion = Number(current?.version ?? 0);
      if (!Number.isInteger(Number(body?.baseVersion)) || Number(body.baseVersion) !== currentVersion) {
        return jsonResponse({ error: 'The original Ellie changed since you opened it (maybe from the old admin tools). Reload and try again.' }, 409);
      }

      const now = new Date().toISOString();
      const lessons = rawLessons.map((lesson: any) => normalizeVocabLesson(lesson, now, 'Custom')).filter(Boolean);
      if (lessons.length !== rawLessons.length) {
        return jsonResponse({ error: 'Some lessons are incomplete. Each needs a title and at least one word.' }, 400);
      }
      stampLessonOrder(lessons, now);
      const chapters = rawChapters.map((chapter: any) => normalizeChapter(chapter, now, true)).filter(Boolean);
      if (chapters.length !== rawChapters.length) {
        return jsonResponse({ error: 'Some chapters are incomplete. Each needs a level, a title and a web link or a lesson.' }, 400);
      }

      const existing: any = current?.payload ?? {};
      const rawGrammar = Array.isArray(body?.customGrammarLessons) ? body.customGrammarLessons : null;
      if (rawGrammar && rawGrammar.length > GRAMMAR_LIMITS.lessons) return jsonResponse({ error: 'Too many grammar lessons.' }, 400);
      const grammarLessons = rawGrammar ? rawGrammar.map((lesson: any) => normalizeGrammarLesson(lesson, now)).filter(Boolean) : null;
      if (rawGrammar && grammarLessons && grammarLessons.length !== rawGrammar.length) {
        return jsonResponse({ error: 'Some grammar lessons are incomplete. Each needs a title and something to read or practise.' }, 400);
      }
      const payload = {
        ...existing,
        chapterLinkOverrides: Array.isArray(existing.chapterLinkOverrides) ? existing.chapterLinkOverrides : [],
        customChapters: chapters,
        customVocabularyLessons: lessons,
        ...(grammarLessons ? { customGrammarLessons: grammarLessons } : {}),
        ...(body?.chapterEdits !== undefined ? { chapterEdits: parseChapterEdits(body.chapterEdits) } : {}),
        ...(body?.lessonEdits !== undefined ? { lessonEdits: parseLessonEdits(body.lessonEdits) } : {}),
      };
      const nextVersion = currentVersion + 1;
      const write = current
        ? db.from(LIVE_TABLE).update({ version: nextVersion, payload, published_at: now, published_by: userId }).eq('id', 'live').eq('version', currentVersion).select('version,published_at').maybeSingle()
        : db.from(LIVE_TABLE).insert({ id: 'live', version: nextVersion, payload, published_at: now, published_by: userId }).select('version,published_at').maybeSingle();
      const { data: published, error: publishError } = await write;
      if (publishError || !published) {
        return jsonResponse({ error: 'Someone else published at the same time. Reload and try again.' }, 409);
      }
      return jsonResponse({
        version: Number(published.version),
        publishedAt: published.published_at,
        lessonCount: lessons.length,
        chapterCount: chapters.length,
      });
    }

    if (body.action === 'admin-leaderboard') {
      const scope = body?.scope === 'year' || body?.scope === 'all' ? body.scope : 'week';
      const paris = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
      const dayString = (date: Date) =>
        `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      let fromDay: string;
      let untilDay: string;
      if (scope === 'all') {
        fromDay = '';
        untilDay = '';
      } else if (scope === 'week') {
        const monday = new Date(paris.getFullYear(), paris.getMonth(), paris.getDate() - ((paris.getDay() + 6) % 7));
        fromDay = dayString(monday);
        untilDay = dayString(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7));
      } else {
        const startYear = paris.getFullYear() - (paris.getMonth() >= 8 ? 0 : 1);
        fromDay = `${startYear}-09-01`;
        untilDay = `${startYear + 1}-09-01`;
      }

      const readAll = async (build: (from: number, to: number) => PromiseLike<{ data: any[] | null; error: unknown }>) => {
        const all: any[] = [];
        for (let from = 0; from < 100000; from += 1000) {
          const { data, error } = await build(from, from + 999);
          if (error) return null;
          all.push(...(data ?? []));
          if (!data || data.length < 1000) break;
        }
        return all;
      };
      let withHidden = true;
      let profiles = await readAll((from, to) =>
        db.from(PROFILES_TABLE).select('id,username,display_name,xp,hide_from_leaderboard,banned_at').order('id').range(from, to));
      // Before the owner_ban migration there is no banned_at column.
      if (!profiles) {
        profiles = await readAll((from, to) =>
          db.from(PROFILES_TABLE).select('id,username,display_name,xp,hide_from_leaderboard').order('id').range(from, to));
      }
      if (!profiles) {
        withHidden = false;
        profiles = await readAll((from, to) => db.from(PROFILES_TABLE).select('id,username,display_name,xp').order('id').range(from, to));
      }
      if (!profiles) return jsonResponse({ error: 'Could not load the students.' }, 500);
      const totalXp = (profile: any) => Math.max(0, Math.floor(Number(profile.xp) || 0));
      const xpByUser = new Map<string, number>();
      if (scope === 'all') {
        profiles.forEach((profile: any) => xpByUser.set(profile.id, totalXp(profile)));
      } else {
        const days = await readAll((from, to) =>
          db.from('student_daily_xp').select('user_id,xp').gte('day', fromDay).lt('day', untilDay).order('user_id').order('day').range(from, to));
        if (!days) return jsonResponse({ error: 'Could not load the XP. Is the leaderboard set up in Supabase?' }, 500);
        days.forEach((row: any) => xpByUser.set(row.user_id, (xpByUser.get(row.user_id) ?? 0) + (Number(row.xp) || 0)));
      }
      // Missing until the name filter migration is run: then no name is marked.
      const { data: blockedIds } = await db.rpc('student_profiles_with_blocked_names');
      const blocked = new Set<string>(Array.isArray(blockedIds) ? blockedIds.map((row: any) => String(row?.student_profiles_with_blocked_names ?? row)) : []);
      const ranked = profiles
        .map((profile: any) => ({
          id: String(profile.id),
          name: asTrimmedString(profile.display_name) || asTrimmedString(profile.username) || '?',
          username: asTrimmedString(profile.username),
          xp: xpByUser.get(profile.id) ?? 0,
          totalXp: totalXp(profile),
          hidden: withHidden && profile.hide_from_leaderboard === true,
          blockedName: blocked.has(String(profile.id)),
          banned: !!profile.banned_at,
        }))
        .sort((a, b) => b.xp - a.xp || a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
      return jsonResponse({
        scope,
        fromDay,
        total: ranked.length,
        students: ranked.map((student, index) => ({ place: index + 1, ...student })),
      });
    }

    if (body.action === 'admin-name-rules') {
      const { data, error } = await db.from(NAME_RULES_TABLE).select('word,kind').order('word');
      if (error) return jsonResponse({ error: 'The name filter is not set up in Supabase yet. Run the student_name_filter migration.' }, 500);
      return jsonResponse({ rules: (data ?? []).map((row: any) => ({ word: String(row.word), kind: String(row.kind) })) });
    }

    if (body.action === 'admin-name-rule-add') {
      const word = cleanNameRuleWord(asTrimmedString(body?.word));
      const kind = NAME_RULE_KINDS.includes(body?.kind) ? body.kind : '';
      if (!kind) return jsonResponse({ error: 'Unknown kind of rule.' }, 400);
      if (word.length < 2 || word.length > 40) return jsonResponse({ error: 'Use 2 to 40 letters.' }, 400);
      const { error } = await db.from(NAME_RULES_TABLE).upsert({ word, kind }, { onConflict: 'word' });
      if (error) return jsonResponse({ error: 'Could not save the word.' }, 500);
      return jsonResponse({ ok: true, word, kind });
    }

    if (body.action === 'admin-name-rule-remove') {
      const word = asTrimmedString(body?.word);
      if (!/^[a-z]{2,40}$/.test(word)) return jsonResponse({ error: 'Unknown word.' }, 400);
      const { error } = await db.from(NAME_RULES_TABLE).delete().eq('word', word);
      if (error) return jsonResponse({ error: 'Could not remove the word.' }, 500);
      return jsonResponse({ ok: true });
    }

    if (body.action === 'admin-name-check') {
      const name = asTrimmedString(body?.name).slice(0, 60);
      if (!name) return jsonResponse({ error: 'Type a name.' }, 400);
      const { data, error } = await db.rpc('student_name_blocked_by', { p_name: name });
      if (error) return jsonResponse({ error: 'The name filter is not set up in Supabase yet. Run the student_name_filter migration.' }, 500);
      return jsonResponse({ blockedBy: typeof data === 'string' ? data : null });
    }

    if (body.action === 'admin-rename-student') {
      const targetId = asTrimmedString(body?.userId);
      const name = asTrimmedString(body?.name).replace(/\s+/g, ' ');
      if (!/^[0-9a-f-]{36}$/i.test(targetId)) return jsonResponse({ error: 'Unknown student.' }, 400);
      if (!name || name.length > 40) return jsonResponse({ error: 'Use a name of 1 to 40 characters.' }, 400);
      const { data: renamed, error } = await db
        .from(PROFILES_TABLE)
        .update({ display_name: name, updated_at: new Date().toISOString() })
        .eq('id', targetId)
        .select('id')
        .maybeSingle();
      if (error) return jsonResponse({ error: 'Could not rename the student.' }, 500);
      if (!renamed) return jsonResponse({ error: 'Student not found.' }, 404);
      // The app shows the sign-in name until it reloads the profile: keep it the same.
      await db.auth.admin.updateUserById(targetId, { user_metadata: { display_name: name } });
      return jsonResponse({ ok: true, name });
    }

    if (body.action === 'admin-ban-student') {
      const targetId = asTrimmedString(body?.userId);
      if (!/^[0-9a-f-]{36}$/i.test(targetId)) return jsonResponse({ error: 'Unknown student.' }, 400);
      const now = new Date().toISOString();
      const { data: changed, error } = await db
        .from(PROFILES_TABLE)
        .update({ banned_at: body?.banned === true ? now : null, updated_at: now })
        .eq('id', targetId)
        .select('id')
        .maybeSingle();
      if (error) return jsonResponse({ error: 'Could not change the ban. Is the owner_ban migration run in Supabase?' }, 500);
      if (!changed) return jsonResponse({ error: 'Student not found.' }, 404);
      return jsonResponse({ ok: true });
    }

    if (body.action === 'admin-reset-xp') {
      const targetId = asTrimmedString(body?.userId);
      if (!/^[0-9a-f-]{36}$/i.test(targetId)) return jsonResponse({ error: 'Unknown student.' }, 400);
      const now = new Date().toISOString();
      const { data: reset, error } = await db
        .from(PROFILES_TABLE)
        .update({ xp: 0, xp_reset_at: now, updated_at: now })
        .eq('id', targetId)
        .select('id')
        .maybeSingle();
      if (error) return jsonResponse({ error: 'Could not reset the XP. Is the owner_xp_reset migration run in Supabase?' }, 500);
      if (!reset) return jsonResponse({ error: 'Student not found.' }, 404);
      const [days, xpDay] = await Promise.all([
        db.from('student_daily_xp').delete().eq('user_id', targetId),
        db.from('student_progress_items').delete().eq('user_id', targetId).eq('type', 'achievement').eq('item_key', 'xp_day'),
      ]);
      if (days.error || xpDay.error) return jsonResponse({ error: 'The total is reset, but the weekly XP could not be cleared. Try again.' }, 500);
      return jsonResponse({ ok: true });
    }

    if (body.action === 'admin-reset-password') {
      const typedUsername = typeof body?.username === 'string' ? body.username : '';
      const username = normalizeUsername(typedUsername);
      const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
      if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
        return jsonResponse({ error: 'Username must be 3 to 32 letters, numbers, dots, dashes, or underscores.' }, 400);
      }
      if (newPassword.length < 6 || newPassword.length > 72) {
        return jsonResponse({ error: 'New password must be 6 to 72 characters.' }, 400);
      }
      let { data: profile, error: profileError } = await db.from(PROFILES_TABLE).select('id,username').eq('username', username).maybeSingle();
      if (profileError) return jsonResponse({ error: 'Could not find the student.' }, 500);
      const legacy = legacyUsername(typedUsername);
      if (!profile?.id && legacy !== username && /^[a-z0-9._-]{3,32}$/.test(legacy)) {
        const legacyResult = await db.from(PROFILES_TABLE).select('id,username').eq('username', legacy).maybeSingle();
        if (legacyResult.error) return jsonResponse({ error: 'Could not find the student.' }, 500);
        profile = legacyResult.data;
      }
      if (!profile?.id) return jsonResponse({ error: 'Student not found.' }, 404);
      const { error: resetError } = await db.auth.admin.updateUserById(profile.id, { password: newPassword });
      if (resetError) return jsonResponse({ error: resetError.message || 'Could not reset the password.' }, 400);
      return jsonResponse({ ok: true, username: profile.username ?? username });
    }

    if (body.action !== 'admin-set-suspended' && body.action !== 'admin-delete-teacher') {
      return jsonResponse({ error: 'Unknown action.' }, 400);
    }

    const targetId = asTrimmedString(body?.userId);
    if (!/^[0-9a-f-]{36}$/i.test(targetId)) return jsonResponse({ error: 'Unknown teacher.' }, 400);
    if (targetId === userId) return jsonResponse({ error: 'You cannot do this to your own account.' }, 400);

    if (body.action === 'admin-set-suspended') {
      if (typeof body?.suspended !== 'boolean') return jsonResponse({ error: 'Missing value.' }, 400);
      const { error } = await db.from(TEACHERS_TABLE).update({ suspended: body.suspended }).eq('user_id', targetId);
      if (error) return jsonResponse({ error: 'Could not update the teacher.' }, 500);
      return jsonResponse({ ok: true });
    }

    if (body.action === 'admin-delete-teacher') {
      const { error: packsError } = await db.from(PACKS_TABLE).delete().eq('owner_id', targetId);
      if (packsError) return jsonResponse({ error: 'Could not delete the teacher.' }, 500);
      // The row stays, marked blocked, so the account cannot sign up as a teacher again.
      const { error } = await db
        .from(TEACHERS_TABLE)
        .upsert({ user_id: targetId, suspended: false, blocked: true }, { onConflict: 'user_id' });
      if (error) return jsonResponse({ error: 'Could not delete the teacher.' }, 500);
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: 'Unknown action.' }, 400);
  }

  if (isSuspended) return jsonResponse({ error: 'Your access is paused. Contact the owner.' }, 403);
  if (!isTeacher) return jsonResponse({ error: 'This account is not a teacher account.' }, 403);

  if (body?.action === 'create') {
    const name = asTrimmedString(body?.name);
    if (!name || name.length > 60) return jsonResponse({ error: 'Give the class a name (60 characters at most).' }, 400);

    const { count } = await db.from(PACKS_TABLE).select('code', { count: 'exact', head: true }).eq('owner_id', userId);
    if ((count ?? 0) >= MAX_PACKS_PER_TEACHER) {
      return jsonResponse({ error: `You can have ${MAX_PACKS_PER_TEACHER} classes at most.` }, 400);
    }

    for (let attempt = 0; attempt < 8; attempt += 1) {
      const code = makeCode();
      const { data: created, error } = await db
        .from(PACKS_TABLE)
        .insert({ code, name, owner_id: userId })
        .select('code,name,version,payload,published_at')
        .maybeSingle();
      if (created) {
        return jsonResponse({
          code: created.code,
          name: created.name,
          version: Number(created.version),
          publishedAt: created.published_at,
          payload: created.payload,
        });
      }
      if (error && error.code !== '23505') return jsonResponse({ error: 'Could not create the class.' }, 500);
    }
    return jsonResponse({ error: 'Could not find a free class code. Try again.' }, 500);
  }

  if (body?.action === 'publish') {
    const code = asTrimmedString(body?.code).toUpperCase();
    const name = asTrimmedString(body?.name);
    if (!code) return jsonResponse({ error: 'Missing class code.' }, 400);
    if (!name || name.length > 60) return jsonResponse({ error: 'Give the class a name (60 characters at most).' }, 400);

    const { data: pack, error: packError } = await db
      .from(PACKS_TABLE)
      .select('code,version,owner_id')
      .eq('code', code)
      .maybeSingle();
    if (packError) return jsonResponse({ error: 'Could not load the class.' }, 500);
    if (!pack || pack.owner_id !== userId) return jsonResponse({ error: 'Class not found.' }, 404);

    const rawIds = Array.isArray(body?.libraryVocabIds) ? body.libraryVocabIds : [];
    const rawLessons = Array.isArray(body?.customVocabularyLessons) ? body.customVocabularyLessons : [];
    const rawChapters = Array.isArray(body?.customChapters) ? body.customChapters : [];
    const rawTopics = Array.isArray(body?.hiddenGrammarTopics) ? body.hiddenGrammarTopics : [];
    const rawHiddenLessons = Array.isArray(body?.hiddenGrammarLessons) ? body.hiddenGrammarLessons : [];
    if (
      rawIds.length > MAX_LIBRARY_IDS ||
      rawLessons.length > MAX_CUSTOM_LESSONS ||
      rawChapters.length > MAX_CHAPTERS ||
      rawTopics.length > MAX_HIDDEN_TOPICS ||
      rawHiddenLessons.length > MAX_HIDDEN_GRAMMAR_LESSONS
    ) {
      return jsonResponse({ error: 'The class content is too large.' }, 400);
    }
    const libraryVocabIds = [...new Set(rawIds.map((id: unknown) => asTrimmedString(id)).filter(Boolean))];
    if (libraryVocabIds.some((id) => (id as string).length > 64)) {
      return jsonResponse({ error: 'A library lesson id is invalid.' }, 400);
    }

    const now = new Date().toISOString();
    const customVocabularyLessons = rawLessons.map((lesson: any) => normalizeVocabLesson(lesson, now)).filter(Boolean);
    if (customVocabularyLessons.length !== rawLessons.length) {
      return jsonResponse({ error: 'Some of your lessons are incomplete. Each needs a title and at least one word.' }, 400);
    }

    stampLessonOrder(customVocabularyLessons, now);

    const customChapters = rawChapters.map((chapter: any) => normalizeChapter(chapter, now)).filter(Boolean);
    if (customChapters.length !== rawChapters.length) {
      return jsonResponse({ error: 'Some chapters are incomplete. Each needs a level, a title and a web link or a lesson.' }, 400);
    }
    const hiddenGrammarTopics = [...new Set(rawTopics.map((topic: unknown) => asTrimmedString(topic)).filter(Boolean))]
      .filter((topic) => (topic as string).length <= 80);
    const hiddenGrammarLessons = [...new Set(rawHiddenLessons.map((id: unknown) => asTrimmedString(id)).filter(Boolean))]
      .filter((id) => (id as string).length <= 64);
    const showCredit = body?.showCredit !== false;
    const creditName = asTrimmedString(body?.creditName).slice(0, 60);
    const effectiveCredit = showCredit ? creditName || name : '';
    customVocabularyLessons.forEach((lesson: any) => {
      lesson.creditName = effectiveCredit;
    });
    const settings = {
      welcome: asTrimmedString(body?.welcome).slice(0, 300),
      hiddenGrammarTopics,
      hiddenGrammarLessons,
      showCredit,
      creditName,
    };

    const nextVersion = Number(pack.version) + 1;
    const { data: published, error: publishError } = await db
      .from(PACKS_TABLE)
      .update({
        name,
        version: nextVersion,
        published_at: now,
        payload: {
          chapterLinkOverrides: [],
          customChapters,
          customVocabularyLessons,
          libraryVocabIds,
          settings,
        },
      })
      .eq('code', code)
      .eq('owner_id', userId)
      .eq('version', pack.version)
      .select('version,published_at')
      .maybeSingle();
    if (publishError || !published) {
      return jsonResponse({ error: 'The class changed while you were editing. Reload and try again.' }, 409);
    }

    return jsonResponse({
      version: Number(published.version),
      publishedAt: published.published_at,
      libraryLessonCount: libraryVocabIds.length,
      customLessonCount: customVocabularyLessons.length,
      chapterCount: customChapters.length,
    });
  }

  return jsonResponse({ error: 'Unknown action.' }, 400);
});
