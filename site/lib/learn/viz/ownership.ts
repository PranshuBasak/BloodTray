// What becomes of a value when it is handed to a function in Blood's three ways.

export type Way = "borrow" | "mut" | "move";
export type Holder = "caller" | "function" | "nobody";
export type Moment = { owner: Holder; writer: Holder; says: string };

export const CALLS: Record<Way, { call: string; signature: string }> = {
  borrow: { call: "let n = count(names)", signature: "fn count(names: Vec<str>) -> u64" },
  mut: { call: "add(mut names, \"Ada\")", signature: "fn add(mut names: Vec<str>, one: str)" },
  move: { call: "let all = finish(move names)", signature: "fn finish(move names: Vec<str>) -> str" },
};

export function moments(way: Way): Moment[] {
  const start: Moment = { owner: "caller", writer: "caller", says: "Before the call. The caller owns the list and may change it." };
  if (way === "borrow")
    return [
      start,
      { owner: "caller", writer: "nobody", says: "During the call. The function only looks. Nobody may change the list meanwhile, so what it reads can't move under its feet." },
      { owner: "caller", writer: "caller", says: "After the call everything is as before. Nothing was copied: only the address of the list was handed over." },
    ];
  if (way === "mut")
    return [
      start,
      { owner: "caller", writer: "function", says: "During the call. The function alone may change the list. The word mut stands at the call too, so you see it without looking up the function." },
      { owner: "caller", writer: "caller", says: "After the call the list is the caller's again, now with one name more. Still nothing was copied." },
    ];
  return [
    start,
    { owner: "function", writer: "function", says: "During the call. The list belongs to the function now. The caller can't use the name any more: the compiler refuses it." },
    { owner: "nobody", writer: "nobody", says: "After the call the function has used the list up, and its memory was given back right there. No garbage collector has to find out later." },
  ];
}
