import { prisma } from "../../db.js";
import { publish } from "../live/hub.js";
import { loadTopics } from "./source-topics.js";
import { type StationLevel, deriveStations } from "./stations.js";
import {
  AUTO_APPLY_CONFIDENCE,
  AiMatchError,
  type StationCandidate,
  aiMatchAvailable,
  candidatesFor,
  runAiMatch,
  runStationPick,
  takeMatchQuota,
} from "./syllabus-ai-match.js";
import { syncUnitLinks } from "./unit-topics.js";

/**
 * Claude's matching without a button (syllabus-ai-match.ts):
 * - a lesson is matched when it's done and hasn't been since its note last changed (matchedAt null): sure matches are
 *   linked and applied right away, the rest wait as suggestions;
 * - a new source gets Claude's pick of station until its lessons have topics of their own (source-station.ts).
 * Both run in the background after the request, never throw, and tell every open tab to refetch when they finish.
 */

export interface MatchOutcome {
  found: number;
  linked: number;
}

/**
 * Matches one lesson and stores the result: replaces earlier unreviewed suggestions, links the sure ones (origin "ai",
 * so the Library can say Claude linked them) and applies them if the lesson is done. Topics the user already confirmed
 * or removed are left out. Throws AiMatchError when Claude can't help.
 */
export async function matchUnit(userId: string, unitId: string, notesOverride?: string | null): Promise<MatchOutcome | null> {
  const unit = await prisma.studySourceUnit.findFirst({
    where: { id: unitId, source: { userId } },
    include: { source: { select: { title: true, level: true } }, topicLinks: true },
  });
  if (!unit) return null;
  const notes = notesOverride !== undefined ? notesOverride?.trim() || null : unit.notes;
  const reviewed = new Set(unit.topicLinks.filter((l) => l.status !== "suggested").map((l) => l.syllabusItemId));
  const candidates = candidatesFor(await loadTopics(userId), unit.source.level).filter((t) => !reviewed.has(t.id));
  const matches = await runAiMatch({ sourceTitle: unit.source.title, title: unit.title, description: unit.description, notes }, candidates);
  const sure = matches.filter((m) => m.confidence >= AUTO_APPLY_CONFIDENCE);

  await prisma.$transaction(
    async (tx) => {
      await tx.studySourceUnit.update({ where: { id: unit.id }, data: { notes, matchedAt: new Date() } });
      await tx.sourceUnitTopic.deleteMany({ where: { unitId: unit.id, status: "suggested" } });
      if (matches.length > 0) {
        await tx.sourceUnitTopic.createMany({
          data: matches.map((m) => ({
            unitId: unit.id,
            syllabusItemId: m.id,
            status: m.confidence >= AUTO_APPLY_CONFIDENCE ? ("confirmed" as const) : ("suggested" as const),
            origin: "ai" as const,
            confidence: m.confidence,
            reason: m.reason,
          })),
          skipDuplicates: true,
        });
      }
      await syncUnitLinks(tx, unit.id);
    },
    { timeout: 15_000 },
  );
  return { found: matches.length, linked: sure.length };
}

const running = new Set<string>();

/**
 * Background match for a lesson that's done and not yet matched since its note last changed. Skips quietly without
 * an API key, while one is already running, or over the per-user quota (matchedAt stays null, so a later trigger tries
 * again). Failures are logged by syllabus-ai-match.ts and shown in the Library through aiMatchIssue().
 */
export function autoMatchUnit(userId: string, unitId: string): void {
  if (!aiMatchAvailable() || running.has(unitId)) return;
  running.add(unitId);
  void (async () => {
    try {
      const unit = await prisma.studySourceUnit.findFirst({
        where: { id: unitId, source: { userId } },
        select: { completedAt: true, matchedAt: true },
      });
      if (!unit?.completedAt || unit.matchedAt) return;
      if (!takeMatchQuota(userId)) return;
      await matchUnit(userId, unitId);
    } catch (e) {
      if (!(e instanceof AiMatchError)) console.error("[auto-match] lesson", unitId, e);
    } finally {
      running.delete(unitId);
      publish(userId, "learning");
    }
  })();
}

/** The stations Claude may pick for a source: its level and the neighbours, with a few topic titles each. */
export async function stationCandidates(userId: string, level: string | null): Promise<StationCandidate[]> {
  const items = await prisma.syllabusItem.findMany({
    where: { userId },
    select: { id: true, level: true, theme: true, title: true, sortOrder: true, masteryState: true, skippedAt: true },
  });
  const titles = new Map(items.map((i) => [i.id, i.title]));
  const levels = candidatesFor(
    (["a1", "a2", "b1"] as const).map((l) => ({ level: l })),
    level,
  ).map((l) => l.level);
  return levels.flatMap((l) =>
    deriveStations(items as Parameters<typeof deriveStations>[0], l as StationLevel)
      // the exam-prep gate isn't something a source fuels
      .filter((s) => s.state !== "gate")
      .map((s) => ({ key: s.key, level: s.level, index: s.index, theme: s.theme, topics: s.itemIds.slice(0, 6).map((id) => titles.get(id)!) })),
  );
}

/** Background: Claude picks a new source's station from its title and chapters, unless the user chose one meanwhile. */
export function autoPickStation(userId: string, sourceId: string): void {
  if (!aiMatchAvailable()) return;
  void (async () => {
    try {
      const source = await prisma.studySource.findFirst({
        where: { id: sourceId, userId },
        include: { units: { orderBy: { position: "asc" }, select: { title: true }, take: 40 } },
      });
      if (!source || source.stationPinned || source.stationKey) return;
      if (!takeMatchQuota(userId)) return;
      const key = await runStationPick(
        { title: source.title, type: source.type, provider: source.provider, level: source.level, notes: source.notes, unitTitles: source.units.map((u) => u.title) },
        await stationCandidates(userId, source.level),
      );
      if (key) await prisma.studySource.updateMany({ where: { id: source.id, stationPinned: false, stationKey: null }, data: { stationKey: key } });
    } catch (e) {
      if (!(e instanceof AiMatchError)) console.error("[auto-match] station", sourceId, e);
    } finally {
      publish(userId, "learning");
    }
  })();
}
