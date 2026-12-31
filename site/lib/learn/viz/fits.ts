// What a whole number does at the end of its type. Blood stops, C goes round.

export const TYPES = { u8: [0, 255], i8: [-128, 127], u16: [0, 65_535] } as const;
export type Whole = keyof typeof TYPES;

export type Sum = { exact: number; fits: boolean; wrapped: number };

export function add(type: Whole, value: number, by: number): Sum {
  const [least, most] = TYPES[type];
  const exact = value + by;
  const size = most - least + 1;
  return { exact, fits: exact >= least && exact <= most, wrapped: ((((exact - least) % size) + size) % size) + least };
}
