// Counting words letter by letter, one line of Blood at a time (the plain way of module 1).

export const CODE = [
  "fn words(text: str) -> u64 {",
  "    let count: u64 = 0",
  "    let inside = false",
  "    for i in 0..text.len() {",
  "        if text.byte(i) == ' ' {",
  "            inside = false",
  "        } else if !inside {",
  "            inside = true",
  "            count += 1",
  "        }",
  "    }",
  "    count",
  "}",
];

/** Which line is about to run, and what is known at that moment. */
export type Moment = { line: number; i: number | null; count: number | null; inside: boolean | null; says: string };

export function traceWords(text: string): Moment[] {
  const out: Moment[] = [{ line: 0, i: null, count: null, inside: null, says: `\`words\` is called with ${text.length} letters.` }];
  let count = 0;
  let inside = false;
  out.push({ line: 1, i: null, count, inside: null, says: "Nothing is counted yet." });
  out.push({ line: 2, i: null, count, inside, says: "We are not inside a word." });
  for (let i = 0; i < text.length; i++) {
    out.push({ line: 3, i, count, inside, says: `Look at letter ${i}.` });
    if (text[i] === " ") {
      inside = false;
      out.push({ line: 5, i, count, inside, says: "A space. Whatever word there was is over." });
    } else if (!inside) {
      inside = true;
      out.push({ line: 7, i, count, inside, says: "A letter after a gap: a word begins." });
      count += 1;
      out.push({ line: 8, i, count, inside, says: `That makes ${count}.` });
    } else {
      out.push({ line: 6, i, count, inside, says: "Still the same word, so nothing to do." });
    }
  }
  out.push({ line: 11, i: null, count, inside, says: `The last line is the result: ${count}.` });
  return out;
}
