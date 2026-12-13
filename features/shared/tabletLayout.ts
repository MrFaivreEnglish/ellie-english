import { setNativeTabletWideLayout } from './responsiveLayout';

// The wide layout on a tablet held sideways is tried on these accounts first.
// To give it to everyone, make tabletWideLayoutFor return true.
export const TABLET_LAYOUT_TEST_USERNAMES = ['skadouille', 'mrsfaivre'];

export const tabletWideLayoutFor = (username: string | null | undefined) =>
  TABLET_LAYOUT_TEST_USERNAMES.includes(String(username ?? '').trim().toLowerCase());

export const applyTabletWideLayoutFor = (username: string | null | undefined) =>
  setNativeTabletWideLayout(tabletWideLayoutFor(username));
