// Shared desktop-web layout tokens for Grammar and Vocabulary exercise screens
// (Quiz/Fill/Reorder/Translate, Cards/Match/Write). Composes the existing design
// primitives (uiRadii/getSoftShadow) rather than inventing new ones, so every
// exercise's "answer panel" shares one radius/shadow/width recipe instead of each
// screen picking its own numbers.
import { uiRadii, getSoftShadow } from './uiPrimitives';

// Quiz options are single words or short phrases, so a narrower column suits them.
export const QUIZ_OPTIONS_MAX_WIDTH = 560;

// The panel that hosts the interactive controls for an exercise (Fill's input+
// button card, Reorder/Translate's build area, Write's answer card).
export const EXERCISE_PANEL_RADIUS = uiRadii.exerciseCard; // 20
export const getExercisePanelShadow = getSoftShadow;

// One dampening factor for Reorder and Translate, threaded into the chips and the Check
// button (see getChipPreset/getCheckButtonMetrics). Left at 1 (no dampening) to match
// Quiz/Fill, which don't dampen their controls either.
export const CHIP_DESKTOP_SCALE_ADJUSTMENT = 1;
