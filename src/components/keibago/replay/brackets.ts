/** 枠色: cap colour by bracket, 1–8. */
export const BRACKET_COLORS = [
  "#f4f1ea",
  "#1d1d1f",
  "#d8342b",
  "#2f62c9",
  "#f2cd2e",
  "#2f9e4f",
  "#f08a24",
  "#f2a1c0",
];

/** Standard bracket for a horse number in a field of n (JRA/NAR rules). */
export const bracketFor = (horseNumber: number, fieldSize: number): number => {
  if (fieldSize <= 8) return horseNumber;
  const doubles = fieldSize - 8;
  const singles = 8 - doubles;
  if (horseNumber <= singles) return horseNumber;
  return singles + Math.ceil((horseNumber - singles) / 2);
};
