import { preload, setAudioModeAsync, setIsAudioActiveAsync } from 'expo-audio';
import type { AudioPlayerOptions } from 'expo-audio';

export const SUCCESS_SOUND = require('../../assets/success.mp3');
export const BIG_SUCCESS_SOUND = require('../../assets/bigsuccess.mp3');
export const BEST_SUCCESS_SOUND = require('../../assets/bestsuccess.mp3');

// No downloadFirst: on a bundled asset it delays the first sound and misses the preload below.
export const SOUND_EFFECT_OPTIONS: AudioPlayerOptions = {
  keepAudioSessionActive: true,
  updateInterval: 1000,
  preferredForwardBufferDuration: 0,
};

const settle = (maybePromise: unknown) => {
  if (maybePromise && typeof (maybePromise as Promise<unknown>).catch === 'function') {
    (maybePromise as Promise<unknown>).catch(() => {});
  }
};

// A new player uses up the preloaded copy of its sound, so screens call this again after building players.
export const preloadSoundEffects = () => {
  [SUCCESS_SOUND, BIG_SUCCESS_SOUND, BEST_SUCCESS_SOUND].forEach((source) => {
    try {
      settle(preload(source, { preferredForwardBufferDuration: 1 }));
    } catch {}
  });
};

let soundEffectsPrimed = false;

// Set up audio at startup so the first sound is not late. mixWithOthers leaves the student's own music playing.
export const primeSoundEffects = () => {
  if (soundEffectsPrimed) return;
  soundEffectsPrimed = true;

  try {
    settle(
      setAudioModeAsync({
        playsInSilentMode: true,
        interruptionMode: 'mixWithOthers',
        shouldPlayInBackground: false,
        allowsRecording: false,
      })
    );
    settle(setIsAudioActiveAsync(true));
  } catch {}

  preloadSoundEffects();
};

primeSoundEffects();

let soundEffectsEnabled = true;

export const setSoundEffectsEnabled = (enabled: boolean) => {
  soundEffectsEnabled = enabled;
};

type SoundEffectPlayer = {
  currentTime?: number;
  playing?: boolean;
  muted?: boolean;
  volume?: number;
  seekTo: (seconds: number, toleranceMillisBefore?: number, toleranceMillisAfter?: number) => Promise<void>;
  play: () => void;
  pause?: () => void;
};

const WARM_UP_MS = 120;
const warmUpTimers = new WeakMap<SoundEffectPlayer, ReturnType<typeof setTimeout>>();

const settleWarmUp = (player: SoundEffectPlayer, rewind: boolean) => {
  warmUpTimers.delete(player);
  try {
    player.pause?.();
    player.muted = false;
    player.volume = 1;
    if (rewind) void player.seekTo(0, 50, 50).catch(() => {});
  } catch {}
};

// One silent play at mount, so the first real one starts at once. The player is left rewound and unmuted.
export const warmUpSoundEffect = (player: SoundEffectPlayer | null | undefined) => {
  if (!player || warmUpTimers.has(player)) return;

  try {
    player.muted = true;
    player.volume = 0;
    player.play();
    warmUpTimers.set(
      player,
      setTimeout(() => settleWarmUp(player, true), WARM_UP_MS)
    );
  } catch {
    settleWarmUp(player, false);
  }
};

// An answer during the warm-up would play muted, so the warm-up stops here.
const cancelWarmUp = (player: SoundEffectPlayer) => {
  const timer = warmUpTimers.get(player);
  if (timer === undefined) return;
  clearTimeout(timer);
  settleWarmUp(player, false);
};

// For sounds that come quickly one after another: two players take turns, and the next one is rewound ahead of time.
export const replayPooledSoundEffect = (
  players: Array<SoundEffectPlayer | null | undefined>,
  cursor: { current: number }
) => {
  if (!soundEffectsEnabled) return;

  const voices = players.filter((player): player is SoundEffectPlayer => !!player);
  if (voices.length === 0) return;

  const player = voices[cursor.current % voices.length];
  cursor.current = (cursor.current + 1) % voices.length;

  cancelWarmUp(player);

  try {
    if ((player.currentTime ?? 0) > 0.02) {
      void player.seekTo(0, 50, 50).then(() => player.play()).catch(() => {});
    } else {
      player.play();
    }

    const next = voices[cursor.current % voices.length];
    if (next !== player && !next.playing && (next.currentTime ?? 0) > 0.02) {
      // On Android a finished clip starts again when rewound, unless it is paused first.
      next.pause?.();
      void next.seekTo(0, 50, 50).catch(() => {});
    }
  } catch {}
};

// For a sound that must never be heard twice: stop, rewind, then play.
export const restartSoundEffect = (player: SoundEffectPlayer | null | undefined) => {
  if (!soundEffectsEnabled || !player) return;

  cancelWarmUp(player);

  try {
    player.pause?.();
    void player
      .seekTo(0, 50, 50)
      .then(() => player.play())
      .catch(() => {});
  } catch {}
};

export const replaySoundEffect = (player: SoundEffectPlayer) => {
  if (!soundEffectsEnabled) return;

  cancelWarmUp(player);

  try {
    if ((player.currentTime ?? 0) > 0.02) {
      void player.seekTo(0, 50, 50).then(() => player.play()).catch(() => {});
      return;
    }

    player.play();
  } catch {}
};
