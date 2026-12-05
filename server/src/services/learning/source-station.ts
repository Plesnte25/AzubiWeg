import { UNTHEMED, stationKey, type StationLevel } from "./stations.js";

/**
 * The station a source fuels (StudySource.stationKey), chosen without asking unless the user pinned one:
 * the station whose topics the source's lessons cover most (tag matches and confirmed links, done or not), ties going
 * to the earlier one in the syllabus. Before any lesson has topics, the stored key stands: Claude's pick from the
 * title and chapter list (auto-match.ts autoPickStation), or one chosen before stations followed topics.
 */

export interface StationTopic {
  id: string;
  level: string;
  theme: string | null;
}

/** The most-covered station among `topics` (one entry per lesson that covers it), or null when there are none.
 * `order` is each topic's place in the syllabus, for ties. */
export function autoStationKey(topics: StationTopic[], order: Map<string, number>): string | null {
  const count = new Map<string, { n: number; first: number }>();
  for (const t of topics) {
    const key = stationKey(t.level as StationLevel, t.theme?.trim() || UNTHEMED);
    const pos = order.get(t.id) ?? Infinity;
    const c = count.get(key);
    count.set(key, c ? { n: c.n + 1, first: Math.min(c.first, pos) } : { n: 1, first: pos });
  }
  let best: string | null = null;
  let bestC = { n: 0, first: Infinity };
  for (const [key, c] of count) {
    if (c.n > bestC.n || (c.n === bestC.n && c.first < bestC.first)) {
      best = key;
      bestC = c;
    }
  }
  return best;
}

export interface SourceStation {
  stationKey: string | null;
  /** The key comes from the lessons' topics (not the stored pick); false when pinned or still on the stored one. */
  stationFromTopics: boolean;
}

export function effectiveStation(source: { stationKey: string | null; stationPinned: boolean }, auto: string | null): SourceStation {
  if (source.stationPinned || !auto) return { stationKey: source.stationKey, stationFromTopics: false };
  return { stationKey: auto, stationFromTopics: true };
}
