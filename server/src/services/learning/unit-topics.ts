import type { Prisma, SourceUnitTopic } from "@prisma/client";
import { localDateKey } from "./activity.js";
import { setSyllabusItemCompletion } from "./completion-sync.js";
import { dayFor, lockUser, nextSortOrder } from "./days.js";
import { topicTaskData } from "./queue.js";
import { carriesOver } from "./ticket.js";

/**
 * What a confirmed source-lesson → syllabus-topic link does (SourceUnitTopic). It applies once the lesson is done —
 * ticking it in the Library or on the ticket, or confirming a topic on a lesson that's already done:
 * - a topic with no exercise completes (and its ticket tasks tick with it, setSyllabusItemCompletion);
 * - a topic with an exercise goes to "learning" and onto today's ticket, so passing the exercise is the last step
 *   (completing that task still needs a pass, routes/roadmap.ts).
 * Unticking the lesson or removing the link undoes exactly what the link did, never more: a passed exercise, a topic
 * that was already done, or a task you've started on all stay.
 */

type Tx = Prisma.TransactionClient;

export type LinkEffect = "complete" | "learn" | "none";

/** What applying a link to this topic would do. */
export function linkEffect(item: { exerciseType: string | null; masteryState: string; completedAt: Date | null }): LinkEffect {
  if (item.masteryState === "passed" || item.masteryState === "mastered") return "none";
  if (!item.exerciseType) return item.completedAt ? "none" : "complete";
  return "learn";
}

/** The topics a lesson shows as covered: the source's own tags matched to topics, plus confirmed links, minus any
 * the user removed. Suggestions don't count until confirmed. */
export function teachesTopicIds(tagIds: string[], links: { syllabusItemId: string; status: string }[]): string[] {
  const rejected = new Set(links.filter((l) => l.status === "rejected").map((l) => l.syllabusItemId));
  const confirmed = links.filter((l) => l.status === "confirmed").map((l) => l.syllabusItemId);
  return [...new Set([...tagIds, ...confirmed])].filter((id) => !rejected.has(id));
}

const todayDate = () => new Date(localDateKey(new Date()) + "T00:00:00Z");

async function applyLink(tx: Tx, userId: string, link: SourceUnitTopic) {
  if (link.appliedAt) return;
  const item = await tx.syllabusItem.findFirst({ where: { id: link.syllabusItemId, userId } });
  if (!item) return;
  const data: Prisma.SourceUnitTopicUpdateInput = { appliedAt: new Date() };
  const effect = linkEffect(item);
  if (effect === "complete") {
    await setSyllabusItemCompletion(tx, userId, item.id, true);
    data.completedByLink = true;
  } else if (effect === "learn") {
    if (item.masteryState === "not_started") {
      await tx.syllabusItem.update({ where: { id: item.id }, data: { masteryState: "learning" } });
      data.learningByLink = true;
    }
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { roadmapStartedAt: true } });
    const open = await tx.roadmapTask.findFirst({
      where: { syllabusItemId: item.id, day: { userId }, completedAt: null, droppedAt: null },
      select: { id: true },
    });
    if (user.roadmapStartedAt && !open) {
      await lockUser(tx, userId);
      const day = await dayFor(tx, userId, user.roadmapStartedAt, todayDate());
      const task = await tx.roadmapTask.create({
        data: { dayId: day.id, sortOrder: await nextSortOrder(tx, day.id), ...topicTaskData(item) },
      });
      data.takenTaskId = task.id;
    }
  }
  await tx.sourceUnitTopic.update({ where: { id: link.id }, data });
}

async function unapplyLink(tx: Tx, userId: string, link: SourceUnitTopic) {
  if (!link.appliedAt) return;
  const cleared = { appliedAt: null, completedByLink: false, learningByLink: false, takenTaskId: null };
  // another done lesson still covers the topic: it inherits what this link did, and the topic stays as it is
  const other = await tx.sourceUnitTopic.findFirst({
    where: { syllabusItemId: link.syllabusItemId, appliedAt: { not: null }, id: { not: link.id } },
  });
  if (other) {
    await tx.sourceUnitTopic.update({
      where: { id: other.id },
      data: {
        completedByLink: other.completedByLink || link.completedByLink,
        learningByLink: other.learningByLink || link.learningByLink,
        takenTaskId: other.takenTaskId ?? link.takenTaskId,
      },
    });
    await tx.sourceUnitTopic.update({ where: { id: link.id }, data: cleared });
    return;
  }

  const item = await tx.syllabusItem.findFirst({ where: { id: link.syllabusItemId, userId } });
  if (item) {
    if (link.completedByLink && !item.exerciseType && item.completedAt) {
      await setSyllabusItemCompletion(tx, userId, item.id, false);
    }
    if (link.learningByLink && item.masteryState === "learning") {
      const attempts = await tx.exerciseAttempt.count({ where: { userId, syllabusItemId: item.id } });
      if (attempts === 0) await tx.syllabusItem.update({ where: { id: item.id }, data: { masteryState: "not_started" } });
    }
  }
  if (link.takenTaskId) {
    const task = await tx.roadmapTask.findFirst({
      where: { id: link.takenTaskId, day: { userId }, completedAt: null, droppedAt: null },
      select: { id: true, syllabusItemId: true, studySourceUnitId: true, timerSeconds: true, timerRunningSince: true, journalEntry: true, _count: { select: { files: true } } },
    });
    // an untouched task goes back to the queue, like a missed one does (ticket.ts carriesOver)
    if (task && !carriesOver({ ...task, fileCount: task._count.files })) {
      await tx.roadmapTask.update({ where: { id: task.id }, data: { droppedAt: new Date() } });
    }
  }
  await tx.sourceUnitTopic.update({ where: { id: link.id }, data: cleared });
}

/** Applies (lesson done) or undoes (not done) every confirmed link of a lesson. */
export async function syncUnitLinks(tx: Tx, unitId: string) {
  const unit = await tx.studySourceUnit.findUnique({ where: { id: unitId }, select: { completedAt: true, source: { select: { userId: true } } } });
  if (!unit) return;
  const links = await tx.sourceUnitTopic.findMany({ where: { unitId, status: "confirmed" } });
  for (const link of links) {
    if (unit.completedAt) await applyLink(tx, unit.source.userId, link);
    else await unapplyLink(tx, unit.source.userId, link);
  }
}

export interface TopicsChange {
  confirm: string[];
  reject: string[];
  add: string[];
  remove: string[];
}

/**
 * The Library's review of a lesson's topics (ids are syllabus item ids): confirm or reject suggestions, add a topic by
 * hand, remove one (a tag-matched topic is removed with a rejected row so it stays hidden). Confirmed links apply
 * right away when the lesson is already done; removed ones are undone. The caller checks the ids are the user's.
 */
export async function changeUnitTopics(tx: Tx, userId: string, unitId: string, change: TopicsChange) {
  const upsert = (syllabusItemId: string, status: "confirmed" | "rejected", origin: "manual" | "tags") =>
    tx.sourceUnitTopic.upsert({
      where: { unitId_syllabusItemId: { unitId, syllabusItemId } },
      create: { unitId, syllabusItemId, status, origin },
      update: { status },
    });
  const existing = new Map((await tx.sourceUnitTopic.findMany({ where: { unitId } })).map((l) => [l.syllabusItemId, l]));
  for (const id of [...change.reject, ...change.remove]) {
    const link = existing.get(id);
    if (link) await unapplyLink(tx, userId, link);
    await upsert(id, "rejected", link?.origin === "ai" ? "manual" : "tags");
  }
  for (const id of change.confirm) if (existing.has(id)) await upsert(id, "confirmed", "manual");
  for (const id of change.add) await upsert(id, "confirmed", "manual");
  await syncUnitLinks(tx, unitId);
}
