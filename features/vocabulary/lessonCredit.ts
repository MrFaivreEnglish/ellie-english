// The credit badge on a lesson's picture. Mr Faivre's lessons carry no credit field, so they keep his
// badge. A teacher's lessons carry the name the teacher chose; an empty name means "no badge".
export const getLessonCredit = (
  lesson: { creditName?: unknown } | null | undefined
): { show: boolean; label: string | undefined } => {
  const raw = typeof lesson?.creditName === 'string' ? lesson.creditName.trim() : undefined;
  if (raw === undefined) return { show: true, label: undefined };
  if (raw === '') return { show: false, label: undefined };
  return { show: true, label: raw };
};
