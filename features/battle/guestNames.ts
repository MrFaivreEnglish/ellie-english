// Players without an account join battles under a name drawn from these two lists ("Brave Otter"), so no one
// has to type a name and none can be rude. The server accepts only these words: keep the lists in step with
// battle_guest_name_ok in supabase/migrations/20261213100000_battle_guests_and_fairness.sql.
export const GUEST_ADJECTIVES = [
  'Brave', 'Happy', 'Clever', 'Swift', 'Sunny', 'Lucky', 'Jolly', 'Mighty',
  'Gentle', 'Bright', 'Cosmic', 'Fluffy', 'Speedy', 'Calm', 'Bold', 'Witty',
  'Cheerful', 'Golden', 'Silver', 'Super', 'Magic', 'Tiny', 'Giant', 'Funky',
] as const;

export const GUEST_ANIMALS = [
  'Otter', 'Panda', 'Fox', 'Koala', 'Tiger', 'Penguin', 'Dolphin', 'Owl',
  'Rabbit', 'Falcon', 'Turtle', 'Lion', 'Zebra', 'Hedgehog', 'Squirrel', 'Parrot',
  'Whale', 'Wolf', 'Bear', 'Llama', 'Octopus', 'Badger', 'Beaver', 'Eagle',
] as const;

const pick = <T,>(list: readonly T[], random: () => number) => list[Math.floor(random() * list.length) % list.length];

// A new name, never the one given (so "New name" always changes it).
export const randomGuestName = (previous?: string | null, random: () => number = Math.random) => {
  for (let tries = 0; tries < 10; tries += 1) {
    const name = `${pick(GUEST_ADJECTIVES, random)} ${pick(GUEST_ANIMALS, random)}`;
    if (name !== previous) return name;
  }
  return `${GUEST_ADJECTIVES[0]} ${GUEST_ANIMALS[0]}`;
};

export const guestNameAnimal = (name: string) => name.split(' ')[1] ?? '';
