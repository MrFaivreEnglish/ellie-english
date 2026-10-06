import { useEffect, useState } from 'react';
import { getActivePack } from './packStorage';

// The joined teacher's name, or null for the original Ellie (and while teacher features are off).
export const useTeacherName = (): string | null => {
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getActivePack()
      .then((pack) => {
        const trimmed = pack?.name?.trim();
        if (active) setName(trimmed ? trimmed : null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return name;
};
