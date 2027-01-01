// What is left of an address that somebody pasted (`media_address`, engine/address.blood), for YouTube.

export type Look = { ok: boolean; what: string };
export type Verdict = { steps: Look[]; address: string | null };

const HOSTS = ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"];

export function readAddress(typed: string): Verdict {
  const steps: Look[] = [];
  const say = (ok: boolean, what: string) => (steps.push({ ok, what }), ok);
  const no = (): Verdict => ({ steps, address: null });
  const text = typed.trim();

  if (!text || text.length > 2000 || !/^[\x21-\x7e]+$/.test(text)) return say(false, "It is empty, too long, or has characters that no address has."), no();
  const parts = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)(?:\?([^#]*))?/i.exec(text.includes("://") ? text : `https://${text}`);
  if (!parts) return say(false, "It can't be taken apart."), no();
  const [, scheme, place, path, query = ""] = parts;
  if (!say(/^https?$/i.test(scheme), `Scheme: ${scheme}`)) return no();
  if (/[@:]/.test(place)) return say(false, `Host: ${place}, with a name or a port, which no video address has`), no();
  const host = place.toLowerCase();
  if (!say(host === "youtu.be" || HOSTS.includes(host), `Host: ${host || "none"}`)) return no();

  const pieces = path.replace(/^\/+|\/+$/g, "").split("/");
  let id = "";
  if (host === "youtu.be") id = pieces[0];
  else if (pieces[0] === "watch") id = /(?:^|&)v=([^&]*)/.exec(query)?.[1] ?? "";
  else if (["shorts", "live", "embed"].includes(pieces[0])) id = pieces[1] ?? "";
  if (!say(id !== "", id ? `Video: ${id}` : "It names no video")) return no();
  if (!say(/^[A-Za-z0-9_-]{11}$/.test(id), "11 letters, digits, - or _")) return no();
  return { steps, address: `https://www.youtube.com/watch?v=${id}` };
}
