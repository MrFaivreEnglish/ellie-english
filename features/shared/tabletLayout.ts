import { setNativeTabletWideLayout } from './responsiveLayout';

// A tablet held sideways takes the wide (computer) layout, for every student.
export const tabletWideLayoutFor = (_username?: string | null) => true;

export const applyTabletWideLayoutFor = (username: string | null | undefined) =>
  setNativeTabletWideLayout(tabletWideLayoutFor(username));
