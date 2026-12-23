/**
 * Activity as moments, not log lines (People → Activity).
 *
 * A person who joins, marks two films and loves both leaves five rows in the
 * tables. To a reader that's one thing that happened: "meera joined
 * letsee and loved two films". So everything one person did on one day is one
 * story, and everything they said about one title in it is one title: watched,
 * loved, four stars and a line of words sit together under one poster.
 *
 * Pure; `lib/db/activity` reads the rows.
 */
import type { ActivityEvent } from "@/lib/db/activity";

export type StoryTitle = {
  itemId: string;
  itemType: "movie" | "tv";
  name: string;
  imageUrl: string | null;
  watched: boolean;
  watching: boolean;
  loved: boolean;
  /** 1–10. */
  score: number | null;
  words: string | null;
};

export type Story = {
  key: string;
  person: ActivityEvent["person"];
  /** The latest thing in it. */
  at: string;
  /** YYYY-MM-DD on the reader's calendar. */
  day: string;
  titles: StoryTitle[];
  lists: { id: number; name: string }[];
  joined: boolean;
};

function dayOf(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Events newest first in; stories newest first out, one per person per day. */
export function intoStories(events: ActivityEvent[]): Story[] {
  const stories = new Map<string, Story>();
  for (const e of events) {
    const day = dayOf(e.at);
    const key = `${e.person.id}:${day}`;
    let s = stories.get(key);
    if (!s) {
      s = { key, person: e.person, at: e.at, day, titles: [], lists: [], joined: false };
      stories.set(key, s);
    }
    if (e.at > s.at) s.at = e.at;
    if (e.kind === "joined") s.joined = true;
    else if (e.kind === "list") {
      if (e.list && !s.lists.some((l) => l.id === e.list!.id)) s.lists.push(e.list);
    } else if (e.title) {
      let t = s.titles.find((x) => x.itemId === e.title!.itemId && x.itemType === e.title!.itemType);
      if (!t) {
        t = { ...e.title, watched: false, watching: false, loved: false, score: null, words: null };
        s.titles.push(t);
      }
      t.imageUrl ??= e.title.imageUrl;
      if (e.kind === "watched") t.watched = true;
      if (e.kind === "watching") t.watching = true;
      if (e.kind === "loved") t.loved = true;
      // Newest first, so the first score and words seen are the ones that stand.
      if (e.score != null) t.score ??= e.score;
      if (e.words?.trim()) t.words ??= e.words.trim();
    }
  }
  // What someone wrote about, then what they loved, leads the row of posters.
  for (const s of stories.values()) s.titles.sort((a, b) => Number(!!b.words) - Number(!!a.words) || Number(b.loved) - Number(a.loved));
  return [...stories.values()].sort((a, b) => b.at.localeCompare(a.at));
}

/** Stories under the day they happened, newest first. */
export function byDay(stories: Story[]): { day: string; stories: Story[] }[] {
  const days: { day: string; stories: Story[] }[] = [];
  for (const s of stories) {
    const last = days.at(-1);
    if (last?.day === s.day) last.stories.push(s);
    else days.push({ day: s.day, stories: [s] });
  }
  return days;
}

const list = (parts: string[]) => (parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`);

function kinds(titles: StoryTitle[]): string {
  const n = titles.length;
  if (titles.every((t) => t.itemType === "movie")) return `${n} films`;
  return titles.every((t) => t.itemType === "tv") ? `${n} series` : `${n} titles`;
}

/**
 * What they did, as the words after their name. For one title the sentence
 * runs on into its name ("dambro started watching" / *Blade Runner 2049*),
 * because the page sets the name large underneath.
 */
export function storyLine(s: Story): string {
  const parts: string[] = [];
  if (s.joined) parts.push("joined letsee");
  if (s.titles.length === 1) {
    const [t] = s.titles;
    if (t.words) parts.push("wrote about");
    else if (t.loved) parts.push(t.watched ? "watched and loved" : "loved");
    else if (t.watching && !t.watched) parts.push("started watching");
    else if (t.score != null && !t.watched) parts.push("rated");
    else parts.push(t.itemType === "tv" ? "finished" : "watched");
  } else if (s.titles.length > 1) {
    const loved = s.titles.filter((t) => t.loved);
    const started = s.titles.filter((t) => t.watching && !t.watched && !t.loved);
    const rest = s.titles.filter((t) => !t.loved && !(t.watching && !t.watched));
    const one = (t: StoryTitle[], verb: string) => (t.length === 1 ? `${verb} ${t[0].name}` : `${verb} ${kinds(t)}`);
    if (rest.length) parts.push(one(rest, rest.every((t) => t.watched) ? "watched" : "rated"));
    if (loved.length) parts.push(one(loved, "loved"));
    if (started.length) parts.push(one(started, "started"));
  }
  // The film's name follows a single title, so a list made the same day goes before it.
  if (s.lists.length) parts.splice(s.titles.length === 1 ? parts.length - 1 : parts.length, 0, s.lists.length === 1 ? "made a list" : `made ${s.lists.length} lists`);
  return list(parts);
}
