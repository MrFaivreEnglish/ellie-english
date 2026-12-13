// What a guest plays as: a drawn name ("Brave Otter") and a random avatar picture and colour from the ones
// accounts use. The two special borders (Cosmic, Legend gold) are left out: accounts earn them.
import { ACCOUNT_AVATAR_COLOR_PRESETS, ACCOUNT_AVATAR_PRESETS } from '../account/accountAvatarStorage';
import { randomGuestName } from './guestNames';

export type GuestIdentity = { name: string; avatarId: string; colorId: string };

const GUEST_AVATAR_IDS: string[] = ACCOUNT_AVATAR_PRESETS.map((preset) => preset.id);
const GUEST_COLOR_IDS: string[] = ACCOUNT_AVATAR_COLOR_PRESETS.filter((preset) => !preset.borderWidth).map((preset) => preset.id);

const pick = (list: string[], random: () => number) => list[Math.floor(random() * list.length) % list.length];

export const randomGuestIdentity = (previous?: GuestIdentity | null, random: () => number = Math.random): GuestIdentity => ({
  name: randomGuestName(previous?.name, random),
  avatarId: pick(GUEST_AVATAR_IDS, random),
  colorId: pick(GUEST_COLOR_IDS, random),
});
