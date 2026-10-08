import Constants from 'expo-constants';




export type FeatureToggles = {

  showGrammarExerciseCount: boolean;
};

export const featureToggles: FeatureToggles = {

  showGrammarExerciseCount: false,
};

type AppExtraConfig = {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  teacherCode?: string;
  teacherFeatures?: string;
  studentAppUrl?: string;
  studioOwnerOnly?: string;
};

const appExtra = (Constants.expoConfig?.extra ?? {}) as AppExtraConfig;

export const supabaseUrl = (
  process.env.EXPO_PUBLIC_SUPABASE_URL ??
  appExtra.supabaseUrl ??
  ''
).trim();

export const supabaseAnonKey = (
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
  appExtra.supabaseAnonKey ??
  ''
).trim();

// A teacher's own build of Ellie: the code is baked in at build time (EXPO_PUBLIC_TEACHER_CODE),
// so students never type it. Empty for the default Ellie.
export const builtInTeacherCode = (
  process.env.EXPO_PUBLIC_TEACHER_CODE ??
  appExtra.teacherCode ??
  ''
).trim().toUpperCase();

// Where students open Ellie on the web; Ellie Studio builds share links from it.
export const studentAppUrl = (
  process.env.EXPO_PUBLIC_STUDENT_APP_URL ??
  appExtra.studentAppUrl ??
  'https://mrfaivreenglish.github.io/ellie-english/'
).trim();

// Ellie Studio for the owner only (npm run build:studio:owner): no sign-up, no teacher pages, and it opens
// straight into the original Ellie. Anyone who is not the owner is told so.
export const studioOwnerOnly =
  String(process.env.EXPO_PUBLIC_STUDIO_OWNER_ONLY ?? appExtra.studioOwnerOnly ?? '').trim().toLowerCase() === 'on';

// Teacher features (joining a teacher's Ellie by link or code, the teacher's welcome card) are still a
// test. They are OFF unless the build says EXPO_PUBLIC_TEACHER_FEATURES=on (see npm run build:web:test),
// or is a teacher's own build with a built-in code. With them off the app is the original Ellie.
export const teacherFeaturesEnabled =
  builtInTeacherCode.length > 0 ||
  String(process.env.EXPO_PUBLIC_TEACHER_FEATURES ?? appExtra.teacherFeatures ?? '').trim().toLowerCase() === 'on';
