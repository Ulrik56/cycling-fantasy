// Læser cykelkalenderen.dk og podcast-feeds. Uden netværk, så det kan testes for sig.
export type Dane = { name: string; id: number | null };
// race: samme løb på flere dage. Et mesterskab har én side, men flere løb, så navnet er med.
export type Day = { path: string; race: string; day: string; name: string; stage: string | null; tv: string[]; danes: number };

const entities: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
export const text = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]*>/g, " ")
  .replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e) => {
    if (e[0] !== "#") return entities[e.toLowerCase()] ?? all;
    return String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
  }).replace(/\s+/g, " ").trim();

// Herrernes landevejsløb i én måned.
export function calendar(html: string): Day[] {
  const out: Day[] = [];
  for (const part of html.split(/<section class="ck-calendar27__day/).slice(1)) {
    const day = /data-day="(\d{4}-\d\d-\d\d)"/.exec(part)?.[1];
    if (!day) continue;
    for (const [, path, attrs, body] of part.matchAll(/<a href="(\/loeb\/[^"?#]+)" class="ck-calendar27__race([^>]*)>([\s\S]*?)<\/a>/g)) {
      if (!/data-discipline="road"/.test(attrs) || /data-gender="women"/.test(attrs)) continue;
      const title = text((/__race-title">([\s\S]*?)<(?:span|\/div)/.exec(body)?.[1]) ?? "").replace(/\s*\[M\]/, "");
      if (!title || /gravel|cross|kvinder|junior|\[K\]/i.test(title)) continue;
      const split = /^(.*?)\s+-\s+(\d+[a-z]?\. etape.*|prolog.*)$/i.exec(title);
      out.push({
        path, race: `${path.replace(/\/etape\/.*$/, "")}|${split ? split[1] : title}`, day, name: split ? split[1] : title, stage: split ? split[2] : null,
        tv: [...body.matchAll(/__channel">\s*<img[^>]*alt="([^"]+)"/g)].map((m) => text(m[1])),
        danes: Number(/__danes">[\s\S]*?(\d+)\s+dansker/.exec(body)?.[1] ?? 0),
      });
    }
  }
  return out;
}

const key = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/ø/g, "o").replace(/æ/g, "ae").replace(/å/g, "a").split(/[^a-z]+/).filter(Boolean);
const within = (a: string[], b: string[]) => a.length >= 2 && a.every((t) => b.includes(t));

// Danskerne på en løbsside: dem med dansk flag og dem, vi selv kender som danske.
export function danes(html: string, known: { id: number; name: string }[]): Dane[] {
  const list = known.map((k) => ({ ...k, key: key(k.name) }));
  const find = (name: string) => {
    const k = key(name);
    const exact = list.filter((x) => x.key.length === k.length && within(k, x.key));
    const hit = exact.length ? exact : list.filter((x) => within(k, x.key) || within(x.key, k));
    return hit.length === 1 ? hit[0].id : null;
  };
  const section = /<!-- DANSKERE[^>]*-->([\s\S]*?)<!-- (?!DANSKERE)/.exec(html)?.[1] ?? "";
  const flagged = [
    ...[...html.matchAll(/<b>([^<]+)<\/b>\s*<span class="fi fi-dk/g)].map((m) => m[1]),
    ...[...section.matchAll(/<strong[^>]*>([^<]+)<\/strong>/g)].map((m) => m[1]),
  ];
  const others = [
    ...[...html.matchAll(/<li>\s*(\d+ [^<]+)<\/li>/g)].map((m) => m[1]),
    ...[...html.matchAll(/ck-race27-rider-name">\s*<strong>([^<]+)<\/strong>/g)].map((m) => m[1]),
  ];
  const out = new Map<string, Dane>();
  const add = (raw: string, isDane: boolean) => {
    const name = text(raw).replace(/^\d+\s+/, "");
    if (key(name).length < 2) return;
    const id = find(name);
    if (isDane || id) out.set(id ? `#${id}` : key(name).sort().join(" "), { name, id });
  };
  others.forEach((n) => add(n, false));
  flagged.forEach((n) => add(n, true));
  return [...out.values()];
}

// Nyeste afsnit i et podcast-feed.
export function episode(xml: string) {
  const item = /<item[\s>]([\s\S]*?)<\/item>/.exec(xml)?.[1];
  const title = text(/<title>([\s\S]*?)<\/title>/.exec(item ?? "")?.[1] ?? "");
  const date = new Date(text(/<pubDate>([\s\S]*?)<\/pubDate>/.exec(item ?? "")?.[1] ?? ""));
  if (!title || isNaN(date.getTime())) throw new Error("Intet afsnit i feedet");
  return { title, date: date.toISOString() };
}
