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
  studentAppUrl?: string;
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
