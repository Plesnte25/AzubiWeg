import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { localDateKey } from "../services/learning/activity.js";
import { setSyllabusItemCompletion } from "../services/learning/completion-sync.js";
import { fillMissingCourseTopics, loadTopics, sourceViews } from "../services/learning/source-topics.js";
import { AiMatchError, aiMatchAvailable, candidatesFor, runAiMatch, takeMatchQuota } from "../services/learning/syllabus-ai-match.js";
import { changeUnitTopics, syncUnitLinks } from "../services/learning/unit-topics.js";
import { buildSession } from "../services/learning/engine.js";
import { MINUTES_PER_ITEM, computeGoalFeasibility, computeRoutePace } from "../services/learning/pace.js";
import { levelProgress, levelStates, levelStatesWithExamGate, sourcePercent } from "../services/learning/progress.js";
import { QUESTION_BANK } from "../services/learning/question-bank.js";
import {
  EXAM_ATTEMPT_COOLDOWN_DAYS,
  EXAM_PASS_THRESHOLD,
  EXAM_TIME_LIMIT_MINUTES,
  buildExamSession,
  canAttemptExam,
  examAudioTranscript,
  examSectionCounts,
  levelHasExamContent,
  scoreExam,
  suggestedMockDate,
} from "../services/learning/exam.js";
import { weakAreasFromBreakdowns } from "../services/learning/review.js";
import { ensureSyllabusSeeded } from "../services/learning/syllabus-seed.js";
import { failedReview, isReviewDue, nextMastery } from "../services/learning/mastery.js";
import { summarizeMistakes } from "../services/learning/mistakes.js";
import { listeningAudioFor } from "../services/learning/listening-audio.js";
import { buildManualUnits, counterToUnits, type NewUnit, parseContents, resizeManualUnits, unitProgress } from "../services/learning/units.js";
import { fetchSourceDetails, fetchSourceDetailsCached } from "../services/learning/sourceFetch.js";
import { fillPlaylistDescriptions } from "../services/learning/youtubeDescriptions.js";
import { fetchCoverUrl } from "../services/learning/cover.js";
import { deleteStoredFile } from "./files.js";
import { gradeSyllabusExercise } from "../services/learning/exercise-grading.js";
import { examGateForUser, forecastDates, loadQueue } from "../services/learning/queue.js";
import { checkpointStations, deriveStations, isStationKey } from "../services/learning/stations.js";
import { checkpointBank } from "../services/learning/checkpoint.js";
import {
  articleAccuracy,
  pickGenderDrill,
  selfTestScores,
  type DrillAnswer,
} from "../services/learning/self-test-stats.js";
import { deriveGenus, isPhraseHeadword, strength } from "../services/vocab/classify.js";
import { lastGrades } from "./words.js";

export const learningRouter = Router();
learningRouter.use(requireAuth);

const LEVEL = z.enum(["a1", "a2", "b1"]);
const toDate = (s: string) => new Date(s + "T00:00:00Z");
const todayLocal = () => toDate(localDateKey(new Date()));
const SOURCE_TYPE = z.enum(["youtube", "audio", "video", "book", "course", "article", "link"]);
const UNIT_LABEL = z.enum(["lessons", "episodes", "pages", "chapters", "modules"]);
const DIRECTION = z.enum(["de_to_meaning", "meaning_to_de"]);
// the 6 skills a self-test breakdown can be tagged with — a subset of the
// full RoadmapSkill enum (bureaucracy/milestone/reflection aren't quiz topics)
const CORE_SKILL = z.enum(["grammar", "vocab", "listening", "speaking", "writing", "reading"]);

// ── syllabus ──

// shared with the self-paced queue (services/learning/queue.ts); re-exported for dashboard.ts
export { examGateForUser };

/** Route pace for a user's current active level — shared by the Syllabus
 * route's own ROUTE PACE card and Stats' restored "projected" tile (the
 * base Nocturne handoff's own Stats mock shows a "B1 Feb / projected" tile
 * that the shipped Stats.tsx quietly dropped; this is real backing data for
 * it, not a new invention). Re-fetches syllabus items independently rather
 * than sharing the Syllabus route's own broader (files/roadmapTasks-
 * included) query — a second, minimal-select query is cheap and keeps this
 * genuinely reusable from a route that has none of that data loaded. */
async function routePaceForUser(userId: string) {
  const [items, user, examGate] = await Promise.all([
    prisma.syllabusItem.findMany({ where: { userId }, select: { level: true, completedAt: true, skippedAt: true } }),
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { examTargetDate: true, studyCapacityMinutes: true, studyDays: true } }),
    examGateForUser(userId),
  ]);
  const levels = levelProgress(items.map((i, idx) => ({ id: String(idx), level: i.level, title: "", sortOrder: idx, completedAt: i.completedAt })));
  const lockStates = levelStatesWithExamGate(levels, examGate);
  const activeIdx = lockStates.indexOf("active");
  const activeLevel = activeIdx === -1 ? levels[levels.length - 1]?.level : levels[activeIdx]?.level;
  const activeItems = items.filter((i) => i.level === activeLevel);
  const remainingItems = activeItems.filter((i) => i.completedAt === null && i.skippedAt === null).length;
  const today = new Date();
  const pace = computeRoutePace({
    remainingItems,
    recentCompletions: activeItems.filter((i) => i.completedAt !== null).map((i) => i.completedAt as Date),
    examTargetDate: user.examTargetDate,
    today,
  });
  const goalFeasibility = computeGoalFeasibility({
    remainingItems,
    examTargetDate: user.examTargetDate,
    studyCapacityMinutes: user.studyCapacityMinutes,
    studyDaysPerWeek: user.studyDays.filter(Boolean).length,
    today,
  });
  // Settings' readiness box: study hours left in the active level, at the same flat per-item estimate as feasibility
  return { ...pace, goalFeasibility, level: activeLevel ?? null, hoursLeft: Math.round(((remainingItems * MINUTES_PER_ITEM) / 60) * 10) / 10 };
}

learningRouter.get("/pace", async (req, res) => {
  res.json(await routePaceForUser(req.userId));
});

learningRouter.get("/syllabus", async (req, res) => {
  await ensureSyllabusSeeded(req.userId);

  const [items, examGate] = await Promise.all([
    prisma.syllabusItem.findMany({
      where: { userId: req.userId },
      include: {
        files: true,
        // the topic's latest task (taking a topic creates one; see the self-paced queue), so a station row can open it
        roadmapTasks: { select: { id: true }, orderBy: { day: { date: "desc" } }, take: 1 },
      },
      orderBy: [{ level: "asc" }, { sortOrder: "asc" }],
    }),
    examGateForUser(req.userId),
  ]);
  const [queue, capacity] = await Promise.all([
    loadQueue(prisma, req.userId),
    prisma.user.findUniqueOrThrow({ where: { id: req.userId }, select: { studyCapacityMinutes: true, studyDays: true } }),
  ]);
  const projected = forecastDates(queue, capacity, todayLocal());
  const withRoadmapDay = items.map(({ roadmapTasks, ...item }) => ({
    ...item,
    reviewDue: isReviewDue(item.masteryState, item.reviewDueAt),
    // projected from real pace per line; null once done, or outside the active level
    projectedDate: projected.get(item.id) ?? null,
    locked: queue.blocked.has(item.id),
    taken: queue.taken.has(item.id),
    roadmapTaskId: roadmapTasks[0]?.id ?? null,
  }));

  const levels = levelProgress(items);
  const lockStates = levelStatesWithExamGate(levels, examGate);
  // route pace still keys off the syllabus-only "active" level (matches
  // /exam/status's activeLevelFor(), which now also folds in the exam
  // gate) -- a level that's syllabus-100%-but-exam-gated is "active" under
  // both, so this stays correct. Shared with GET /pace (Stats' "projected"
  // tile) via routePaceForUser() — a second, minimal-select query, not
  // reusing `items`/`user`/`examGate` above (see that function's own
  // comment for why).
  const routePace = await routePaceForUser(req.userId);

  res.json({ levels, items: withRoadmapDay, routePace, lockStates, examGate });
});

const exerciseSubmissionSchema = z.object({
  answer: z.string().trim().min(1).max(5000),
  rubricAssessment: z.object({
    taskFulfilled: z.boolean(),
    grammarChecked: z.boolean(),
    understandable: z.boolean(),
  }).nullish(),
  mistakeCategory: z.enum([
    "gender_article", "case", "word_order", "conjugation", "vocabulary",
    "spelling", "pronunciation", "listening_detail", "collocation", "other",
  ]).nullish(),
});

learningRouter.get("/syllabus/:id/workspace", async (req, res) => {
  const item = await prisma.syllabusItem.findFirst({
    where: { id: req.params.id, userId: req.userId },
    include: {
      files: true,
      exerciseAttempts: { orderBy: { createdAt: "desc" }, take: 5 },
      notes: { include: { files: true }, orderBy: { createdAt: "desc" }, take: 10 },
    },
  });
  if (!item) return res.status(404).json({ error: "Syllabus item not found" });
  res.json({ item: { ...item, reviewDue: isReviewDue(item.masteryState, item.reviewDueAt) } });
});

learningRouter.get("/syllabus/:id/audio", async (req, res) => {
  const item = await prisma.syllabusItem.findFirst({
    where: { id: req.params.id, userId: req.userId },
    select: { skill: true, resourceTranscript: true },
  });
  if (!item) return res.status(404).json({ error: "Syllabus item not found" });
  if (item.skill !== "listening" || !item.resourceTranscript) {
    return res.status(404).json({ error: "No generated audio is available for this lesson" });
  }

  const audioPath = await listeningAudioFor(item.resourceTranscript);
  if (!audioPath) return res.status(503).json({ error: "The lesson recording could not be generated. Please try again shortly." });
  res.type("audio/mpeg").setHeader("Cache-Control", "private, max-age=31536000, immutable").sendFile(audioPath);
});

learningRouter.post("/syllabus/:id/exercise", async (req, res) => {
  const parsed = exerciseSubmissionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: z.prettifyError(parsed.error) });

  const item = await prisma.syllabusItem.findFirst({ where: { id: req.params.id, userId: req.userId } });
  if (!item) return res.status(404).json({ error: "Syllabus item not found" });
  if (!item.exerciseType || !item.exercisePrompt) return res.status(400).json({ error: "This topic has no exercise yet" });

  const answer = parsed.data.answer;
  const options = item.exerciseOptions as { options?: unknown[]; correctIndex?: unknown } | null;
  const audioEvidence = item.exerciseType === "listening_audio" || item.exerciseType === "speaking_audio"
    ? await prisma.uploadedFile.findFirst({
      where: { userId: req.userId, syllabusItemId: item.id, kind: "audio_recording" },
      orderBy: { createdAt: "desc" },
      select: { id: true, durationSeconds: true },
    })
    : null;
  const rubric = parsed.data.rubricAssessment;
  const { passed, feedback, results } = gradeSyllabusExercise({
    exerciseType: item.exerciseType,
    skill: item.skill,
    exerciseAnswer: item.exerciseAnswer,
    exerciseOptions: options,
    answer,
    rubricAssessment: rubric,
    audioEvidence: audioEvidence !== null,
    recordingDurationSeconds: audioEvidence?.durationSeconds ?? null,
  });

  const attempt = await prisma.$transaction(async (tx) => {
    const lastSuccessfulAttempt = await tx.exerciseAttempt.findFirst({
      where: { syllabusItemId: item.id, passed: true },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    const recentFailures = await tx.exerciseAttempt.count({
      where: {
        syllabusItemId: item.id,
        passed: false,
        createdAt: {
          gt: lastSuccessfulAttempt?.createdAt ?? new Date(Date.now() - 30 * 86_400_000),
        },
      },
    });
    const created = await tx.exerciseAttempt.create({
      data: {
        userId: req.userId,
        syllabusItemId: item.id,
        answer,
        passed,
        feedback,
        mistakeCategory: passed ? null : parsed.data.mistakeCategory ?? null,
        rubricAssessment: rubric ?? Prisma.JsonNull,
      },
    });
    if (passed) {
      const mastery = nextMastery(item.successfulAttempts, recentFailures);
      await tx.syllabusItem.update({
        where: { id: item.id },
        data: {
          masteryState: mastery.masteryState,
          reviewDueAt: mastery.reviewDueAt,
          successfulAttempts: { increment: 1 },
          lastAttemptAt: new Date(),
        },
      });
      await setSyllabusItemCompletion(tx, req.userId, item.id, true);
    } else {
      await tx.syllabusItem.update({
        where: { id: item.id },
        data: { masteryState: "learning", reviewDueAt: failedReview(), lastAttemptAt: new Date() },
      });
    }
    return created;
  });

  res.json({ passed, feedback, attempt, results: results ?? null });
});

learningRouter.get("/syllabus/mistakes", async (req, res) => {
  const attempts = await prisma.exerciseAttempt.findMany({
    where: { userId: req.userId, passed: false, mistakeCategory: { not: null } },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { mistakeCategory: true, syllabusItemId: true, syllabusItem: { select: { title: true, level: true } } },
  });
  res.json({ mistakes: summarizeMistakes(attempts) });
});

// A "station" is every SyllabusItem sharing (level, theme) — derived, not a
// separate table (see schema.prisma's SyllabusItem.skippedAt comment).
// Registered before PATCH /syllabus/:id — Express matches route registration
// order, and "station" would otherwise be swallowed by :id.

/** All notes across every item in one station — the Syllabus desktop
 * accordion's 3rd column needs this joined view (`Note.syllabusItemId` only
 * links to a single item), so one query here beats N per-item calls for a
 * typically-small (3-8 item) station. */
learningRouter.get("/syllabus/stations/:level/:theme/notes", async (req, res) => {
  const level = LEVEL.safeParse(req.params.level);
  if (!level.success) return res.status(400).json({ error: "Invalid level" });

  const items = await prisma.syllabusItem.findMany({
    where: { userId: req.userId, level: level.data, theme: req.params.theme },
    select: { id: true },
  });
  if (items.length === 0) return res.status(404).json({ error: "No station with that theme" });

  const notes = await prisma.note.findMany({
    where: { syllabusItemId: { in: items.map((i) => i.id) } },
    include: { files: true },
    orderBy: { createdAt: "desc" },
  });
  res.json({ notes });
});

const stationSchema = z.object({ level: LEVEL, theme: z.string().trim().min(1), skipped: z.boolean() });

learningRouter.patch("/syllabus/station", async (req, res) => {
  const parsed = stationSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: z.prettifyError(parsed.error) });

  const { count } = await prisma.syllabusItem.updateMany({
    where: { userId: req.userId, level: parsed.data.level, theme: parsed.data.theme },
    data: { skippedAt: parsed.data.skipped ? new Date() : null },
  });
  if (count === 0) return res.status(404).json({ error: "No station with that theme" });
  res.json({ updated: count });
});

const toggleSchema = z
  .object({
    completed: z.boolean().optional(),
    examples: z.string().max(5000).nullish(),
    exceptions: z.string().max(5000).nullish(),
    commonMistakes: z.string().max(5000).nullish(),
  })
  .refine(
    (d) =>
      d.completed !== undefined ||
      d.examples !== undefined ||
      d.exceptions !== undefined ||
      d.commonMistakes !== undefined,
    { message: "Nothing to update" },
  );

learningRouter.patch("/syllabus/:id", async (req, res) => {
  const parsed = toggleSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: z.prettifyError(parsed.error) });

  const existing = await prisma.syllabusItem.findFirst({
    where: { id: req.params.id, userId: req.userId },
  });
  if (!existing) return res.status(404).json({ error: "Syllabus item not found" });
  if (parsed.data.completed === true && existing.exerciseType) {
    const passedAttempt = await prisma.exerciseAttempt.findFirst({
      where: { userId: req.userId, syllabusItemId: existing.id, passed: true },
    });
    if (!passedAttempt) return res.status(409).json({ error: "Complete and pass the exercise before marking this topic complete" });
  }

  const item = await prisma.$transaction(async (tx) => {
    if (parsed.data.completed !== undefined) {
      // also mirrors onto any linked RoadmapTask (see completion-sync.ts) —
      // this item and its roadmap task(s), if any, are the same fact
      await setSyllabusItemCompletion(tx, req.userId, existing.id, parsed.data.completed);
    }
    const notesUpdate = {
      ...(parsed.data.examples !== undefined ? { examples: parsed.data.examples ?? null } : {}),
      ...(parsed.data.exceptions !== undefined ? { exceptions: parsed.data.exceptions ?? null } : {}),
      ...(parsed.data.commonMistakes !== undefined ? { commonMistakes: parsed.data.commonMistakes ?? null } : {}),
    };
    if (Object.keys(notesUpdate).length > 0) {
      await tx.syllabusItem.update({ where: { id: existing.id }, data: notesUpdate });
    }
    return tx.syllabusItem.findUniqueOrThrow({
      where: { id: existing.id },
      include: { files: true },
    });
  });
  res.json({ item });
});

// A linked RoadmapTask (if any) is detached, not deleted — schema.prisma's
// onDelete: SetNull on that relation already handles it; the task itself
// survives, same as an ordinary reseed/replan already does today.
learningRouter.delete("/syllabus/:id", async (req, res) => {
  const item = await prisma.syllabusItem.findFirst({
    where: { id: req.params.id, userId: req.userId },
    include: { files: true },
  });
  if (!item) return res.status(404).json({ error: "Syllabus item not found" });

  for (const file of item.files) {
    await deleteStoredFile(req.userId, file.storedName);
  }
  await prisma.syllabusItem.delete({ where: { id: item.id } });
  res.status(204).end();
});

const createItemSchema = z.object({
  level: LEVEL,
  category: z.enum(["grammar", "vocab_theme", "skill"]),
  theme: z.string().trim().min(1).max(100),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1000).nullish(),
  // for a brand-new station only — where to insert it; omitted/null = at the
  // end of the level. Ignored when `theme` matches an existing station (the
  // item just joins it at its natural end).
  afterTheme: z.string().trim().min(1).nullish(),
});

// "＋ Item" (adds to an open station) and "＋ Custom station" (a new theme
// group, optionally positioned after an existing station) are the same
// operation: create one SyllabusItem, inserted so its theme group stays
// contiguous in sortOrder — the client's grouping-by-consecutive-theme
// (Vocabulary-page-style) depends on that contiguity, not on any stored
// station id.
learningRouter.post("/syllabus/item", async (req, res) => {
  const parsed = createItemSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: z.prettifyError(parsed.error) });
  const { afterTheme, ...data } = parsed.data;

  const item = await prisma.$transaction(async (tx) => {
    const sameStation = await tx.syllabusItem.findFirst({
      where: { userId: req.userId, level: data.level, theme: data.theme },
      orderBy: { sortOrder: "desc" },
    });
    const anchor =
      sameStation ??
      (afterTheme
        ? await tx.syllabusItem.findFirst({
            where: { userId: req.userId, level: data.level, theme: afterTheme },
            orderBy: { sortOrder: "desc" },
          })
        : null);
    const insertAt = anchor
      ? anchor.sortOrder + 1
      : ((await tx.syllabusItem.aggregate({ where: { userId: req.userId, level: data.level }, _max: { sortOrder: true } }))._max
          .sortOrder ?? -1) + 1;

    await tx.syllabusItem.updateMany({
      where: { userId: req.userId, level: data.level, sortOrder: { gte: insertAt } },
      data: { sortOrder: { increment: 1 } },
    });
    return tx.syllabusItem.create({
      data: { userId: req.userId, sortOrder: insertAt, ...data },
      include: { files: true },
    });
  });
  res.status(201).json({ item });
});

// ── study sources ──

/** A source as the Library shows it: percent, per-lesson `teaches`, and the ticket `plan` (source-topics.ts). */
async function sourceView<S extends Parameters<typeof sourceViews>[1][number]>(userId: string, source: S) {
  return (await sourceViews(userId, [source], todayLocal(), sourcePercent))[0]!;
}

/** Deletes an UploadedFile's bytes + row outright — used when a cover image
 * is replaced or cleared, so the old one doesn't linger unreferenced. */
async function deleteUploadedFile(userId: string, fileId: string): Promise<void> {
  const file = await prisma.uploadedFile.findFirst({ where: { id: fileId, userId } });
  if (!file) return;
  await deleteStoredFile(userId, file.storedName);
  await prisma.uploadedFile.delete({ where: { id: file.id } });
}

const SOURCE_INCLUDE = {
  files: true,
  units: { orderBy: { position: "asc" as const }, include: { topicLinks: true } },
};

learningRouter.get("/sources", async (req, res) => {
  const sources = await prisma.studySource.findMany({
    where: { userId: req.userId },
    include: SOURCE_INCLUDE,
    orderBy: { createdAt: "asc" },
  });
  void fillMissingCourseTopics(req.userId).catch(() => {});
  // aiMatch: whether "Match to syllabus" (Claude) is set up on this server — the Library hides it otherwise
  res.json({ sources: await sourceViews(req.userId, sources, todayLocal(), sourcePercent), aiMatch: aiMatchAvailable() });
});

const STATION_KEY = z.string().refine(isStationKey, "Invalid station key (expected level:theme)");

const createSourceSchema = z.object({
  type: SOURCE_TYPE.default("link"),
  // may be blank on create when a playlist/course URL or a book/podcast
  // title-search is given and matches — the fetched title fills it
  // (validated after the fetch)
  title: z.string().trim().max(200).default(""),
  url: z.url().max(500).nullish(),
  // free-text provider/author/channel — filled by whichever engine matched,
  // or typed manually; always overridable by the user regardless of source
  provider: z.string().trim().max(120).nullish(),
  level: LEVEL.nullish(),
  totalUnits: z.int().min(1).max(10000).nullish(),
  completedUnits: z.int().min(0).max(10000).optional(),
  unitLabel: UNIT_LABEL.default("lessons"),
  notes: z.string().max(1000).nullish(),
  // Plan journey station this source fuels ("level:theme"); Add-source's "Fuel for station" picker
  stationKey: STATION_KEY.nullish(),
  // books: an ISBN typed in "Link or ISBN" (a pasted book link comes as url) — used for the lookup, not stored
  isbn: z.string().trim().max(20).nullish(),
  // a pasted table of contents: one unit per line (units.ts parseContents), titled — a book's chapters
  contents: z.string().max(20_000).nullish(),
  // fill in the details via services/learning/sourceFetch.ts (playlist videos, course lessons, book / podcast
  // lookup, a page's title and image, a default cover). Any failure falls back to what was typed — never an error.
  autoFetch: z.boolean().default(true),
});

const previewSourceSchema = z.object({
  type: SOURCE_TYPE,
  title: z.string().trim().max(200).nullish(),
  url: z.url().max(500).nullish(),
  isbn: z.string().trim().max(20).nullish(),
});

/** Add source's fetch-before-save: what the link or title turns into, without saving anything (units are only
 * counted — the create reuses the cached result). */
learningRouter.post("/sources/preview", async (req, res) => {
  const parsed = previewSourceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: z.prettifyError(parsed.error) });
  const { units, ...details } = await fetchSourceDetailsCached(req.userId, parsed.data);
  res.json({ ...details, unitCount: units.length });
});

learningRouter.post("/sources", async (req, res) => {
  const parsed = createSourceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: z.prettifyError(parsed.error) });

  const { totalUnits, completedUnits, autoFetch, isbn, contents, ...rest } = parsed.data;

  const details = autoFetch
    ? await fetchSourceDetailsCached(req.userId, { type: rest.type, title: rest.title, url: rest.url, isbn })
    : null;
  // a "video" link that is really a playlist is saved as "youtube" (the only type change a fetch makes)
  if (details?.type === "youtube") rest.type = "youtube";
  let units: NewUnit[] = details?.units ?? [];
  const contentTitles = contents ? parseContents(contents) : [];
  if (units.length === 0 && contentTitles.length > 0) units = contentTitles.map((title, position) => ({ position, title }));
  if (units.length === 0 && totalUnits) units = buildManualUnits(totalUnits, rest.unitLabel);
  const fetchOutcome = details?.outcome ?? "manual";
  const scrapedTitle = details?.title ?? null;
  const scrapedProvider = details?.provider ?? null;
  const scrapedCoverUrl = details?.coverImageUrl ?? null;
  const scrapedTotalUnits = details?.totalUnits ?? null;

  const finalTitle = rest.title || scrapedTitle || "";
  if (!finalTitle) {
    return res.status(400).json({ error: "Title is required (or paste/search a URL or title that matches something real)" });
  }

  const total = units.length > 0 ? units.length : (totalUnits ?? scrapedTotalUnits ?? null);
  const completed = units.length > 0 ? 0 : Math.min(completedUnits ?? 0, total ?? Infinity);
  const source = await prisma.studySource.create({
    data: {
      userId: req.userId,
      ...rest,
      title: finalTitle,
      url: rest.url ?? null,
      provider: rest.provider ?? scrapedProvider,
      coverImageUrl: scrapedCoverUrl,
      level: rest.level ?? null,
      notes: rest.notes ?? null,
      stationKey: rest.stationKey ?? null,
      totalUnits: total,
      completedUnits: completed,
      // DW course lessons arrive tagged; anything else has nothing to fetch later either
      topicsFetchedAt: fetchOutcome === "course" || !rest.url?.includes("learngerman.dw.com") ? new Date() : null,
      units: { create: units },
    },
    include: SOURCE_INCLUDE,
  });
  // lesson descriptions come from each video's own page: one at a time, in the background (KNOWN_ISSUES #33)
  if (fetchOutcome === "playlist") void fillPlaylistDescriptions(source.id).catch(() => {});
  res.status(201).json({ source: await sourceView(req.userId, source), fetch: fetchOutcome });
});

// Deliberately NOT createSourceSchema.omit({autoFetch:true}).partial():
// several create fields (type/title/unitLabel) carry a `.default(...)` for
// create semantics, and Zod's `.partial()` still applies a field's default
// when the key is simply absent from the input — so a real partial update
// that only touches, say, coverFileId would have silently reset type back
// to "link" and title to "" on every save. Every field here is genuinely
// optional with no default, so an omitted key means "leave it alone."
const patchSourceSchema = z.object({
  type: SOURCE_TYPE.optional(),
  title: z.string().trim().max(200).optional(),
  url: z.url().max(500).nullish(),
  provider: z.string().trim().max(120).nullish(),
  level: LEVEL.nullish(),
  totalUnits: z.int().min(1).max(10000).nullish(),
  completedUnits: z.int().min(0).max(10000).optional(),
  unitLabel: UNIT_LABEL.optional(),
  notes: z.string().max(1000).nullish(),
  stationKey: STATION_KEY.nullish(),
  // set via a two-step flow: upload the image (kind: "source_cover",
  // studySourceId: this id) via the existing generic file-upload route,
  // then PATCH here with the new file's id. null clears the cover.
  coverFileId: z.string().nullish(),
  // re-fetch the default cover from the link (Library "Refresh cover"); a changed url does this too
  refetchCover: z.boolean().optional(),
  // Source modal "Fetch details": look the source up again (sourceFetch.ts) and fill only what's still empty —
  // provider, cover, and the unit count when it has no units yet. `isbn` narrows a book lookup.
  refetchDetails: z.boolean().optional(),
  isbn: z.string().trim().max(20).nullish(),
  // Source modal "Chapters": a pasted table of contents replaces the unit titles (see the handler)
  contents: z.string().max(20_000).optional(),
  // Source modal "List the episodes": a counter-only source gets one unit per episode (counterToUnits), ticks kept
  listUnits: z.literal(true).optional(),
  // Today's ticket takes this source's next lesson every study day (source-lessons.ts)
  dailyLesson: z.boolean().optional(),
  // minutes a lesson is budgeted at; null = the type's default
  minutesPerUnit: z.int().min(1).max(600).nullish(),
});

learningRouter.patch("/sources/:id", async (req, res) => {
  const parsed = patchSourceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: z.prettifyError(parsed.error) });

  const existing = await prisma.studySource.findFirst({
    where: { id: req.params.id, userId: req.userId },
    include: { units: true },
  });
  if (!existing) return res.status(404).json({ error: "Study source not found" });

  const { refetchCover, refetchDetails, isbn, contents, listUnits, ...data } = parsed.data;
  const hasUnits = existing.units.length > 0;
  if (listUnits) {
    if (hasUnits) return res.status(400).json({ error: "This source already has a list" });
    const units = counterToUnits(existing.totalUnits, existing.completedUnits, existing.unitLabel);
    if (units.length === 0) return res.status(400).json({ error: "Add the first one with its title instead" });
    const now = new Date();
    const source = await prisma.$transaction(async (tx) => {
      await tx.studySourceUnit.createMany({
        data: units.map(({ done, ...u }) => ({ ...u, sourceId: existing.id, completedAt: done ? now : null })),
      });
      return tx.studySource.update({
        where: { id: existing.id },
        data: { totalUnits: units.length, completedUnits: units.filter((u) => u.done).length },
        include: SOURCE_INCLUDE,
      });
    });
    return res.json({ source: await sourceView(req.userId, source) });
  }
  if (contents !== undefined) {
    // Units from a pasted table of contents. Renaming keeps each unit's tick and ticket history by position; a source
    // tracked in pages starts over, since page 3 being done says nothing about chapter 3.
    const titles = parseContents(contents);
    if (titles.length === 0) return res.status(400).json({ error: "Paste at least one chapter, one per line" });
    const fresh = existing.unitLabel === "pages";
    const sorted = [...existing.units].sort((a, b) => a.position - b.position);
    const source = await prisma.$transaction(async (tx) => {
      if (fresh) await tx.studySourceUnit.deleteMany({ where: { sourceId: existing.id } });
      const kept = fresh ? [] : sorted.slice(0, titles.length);
      const dropped = fresh ? [] : sorted.slice(titles.length);
      if (dropped.length > 0) await tx.studySourceUnit.deleteMany({ where: { id: { in: dropped.map((u) => u.id) } } });
      for (const [i, u] of kept.entries()) if (u.title !== titles[i]) await tx.studySourceUnit.update({ where: { id: u.id }, data: { title: titles[i]! } });
      const next = kept.reduce((m, u) => Math.max(m, u.position + 1), 0);
      if (titles.length > kept.length) {
        await tx.studySourceUnit.createMany({
          data: titles.slice(kept.length).map((title, i) => ({ sourceId: existing.id, position: next + i, title })),
        });
      }
      const progress = unitProgress(await tx.studySourceUnit.findMany({ where: { sourceId: existing.id } }));
      return tx.studySource.update({
        where: { id: existing.id },
        data: {
          ...data,
          unitLabel: data.unitLabel ?? (fresh ? "chapters" : existing.unitLabel),
          totalUnits: progress.total,
          completedUnits: progress.done,
        },
        include: SOURCE_INCLUDE,
      });
    });
    return res.json({ source: await sourceView(req.userId, source) });
  }
  if (data.dailyLesson === false && existing.dailyLesson) {
    // switched off: its lesson leaves the ticket, unless it's done or already worked on (that's history)
    await prisma.roadmapTask.updateMany({
      where: {
        day: { userId: req.userId },
        studySourceUnit: { sourceId: existing.id },
        completedAt: null,
        droppedAt: null,
        timerSeconds: 0,
        timerRunningSince: null,
      },
      data: { droppedAt: new Date() },
    });
  }
  if (refetchDetails) {
    const found = await fetchSourceDetails({ type: existing.type, title: existing.title, url: existing.url, isbn });
    if (found.outcome === "failed" || found.outcome === "manual") return res.status(404).json({ error: "Couldn't find details for this source" });
    const filled = await prisma.studySource.update({
      where: { id: existing.id },
      data: {
        ...(existing.provider ? {} : { provider: found.provider }),
        ...(existing.coverImageUrl || existing.coverFileId ? {} : { coverImageUrl: found.coverImageUrl }),
        // a book's page count stays out of totalUnits: its units are chapters
        ...(hasUnits || existing.totalUnits || !found.totalUnits ? {} : { totalUnits: found.totalUnits }),
      },
      include: SOURCE_INCLUDE,
    });
    return res.json({ source: await sourceView(req.userId, filled), fetch: found.outcome });
  }
  const linkChanged = data.url !== undefined && data.url !== existing.url;
  const coverUrl = data.url !== undefined ? data.url : existing.url;
  const fetchedCover =
    refetchCover || linkChanged ? { coverImageUrl: coverUrl ? await fetchCoverUrl(coverUrl, existing.units) : null } : {};

  if (data.coverFileId !== undefined && data.coverFileId !== null) {
    const file = await prisma.uploadedFile.findFirst({ where: { id: data.coverFileId, userId: req.userId } });
    if (!file) return res.status(404).json({ error: "Cover image file not found" });
  }
  // an old cover being replaced (or cleared) is deleted outright rather than
  // left orphaned — it's never shown anywhere once it stops being the cover
  const oldCoverFileId =
    data.coverFileId !== undefined && existing.coverFileId && existing.coverFileId !== data.coverFileId
      ? existing.coverFileId
      : null;

  // blank titles are only tolerated on create, where the playlist fills them
  if (data.title !== undefined && data.title === "") {
    return res.status(400).json({ error: "Title cannot be empty" });
  }
  if (hasUnits && data.completedUnits !== undefined) {
    return res.status(400).json({ error: "Progress is derived from the lesson checkboxes" });
  }

  if (hasUnits && data.totalUnits !== undefined && data.totalUnits !== null) {
    // resize the manual unit list; scraped playlist units resize the same way
    // (drops from the end / appends placeholders)
    const plan = resizeManualUnits(existing.units, data.totalUnits, data.unitLabel ?? existing.unitLabel);
    const [source] = await prisma.$transaction(async (tx) => {
      if (plan.deletePositions.length > 0) {
        await tx.studySourceUnit.deleteMany({
          where: { sourceId: existing.id, position: { in: plan.deletePositions } },
        });
      }
      if (plan.create.length > 0) {
        await tx.studySourceUnit.createMany({
          data: plan.create.map((u) => ({ ...u, sourceId: existing.id })),
        });
      }
      const units = await tx.studySourceUnit.findMany({ where: { sourceId: existing.id } });
      const progress = unitProgress(units);
      const updated = await tx.studySource.update({
        where: { id: existing.id },
        data: {
          ...data,
          ...fetchedCover,
          totalUnits: progress.total,
          completedUnits: progress.done,
        },
        include: SOURCE_INCLUDE,
      });
      return [updated];
    });
    if (oldCoverFileId) await deleteUploadedFile(req.userId, oldCoverFileId);
    return res.json({ source: await sourceView(req.userId, source) });
  }

  const total = data.totalUnits !== undefined ? data.totalUnits ?? null : existing.totalUnits;
  const completed = data.completedUnits ?? existing.completedUnits;
  const source = await prisma.studySource.update({
    where: { id: existing.id },
    data: {
      ...data,
      ...fetchedCover,
      totalUnits: hasUnits ? existing.totalUnits : total,
      completedUnits: hasUnits
        ? existing.completedUnits
        : Math.max(0, Math.min(completed, total ?? Infinity)),
    },
    include: SOURCE_INCLUDE,
  });
  if (oldCoverFileId) await deleteUploadedFile(req.userId, oldCoverFileId);
  res.json({ source: await sourceView(req.userId, source) });
});

const unitPatchSchema = z
  .object({
    done: z.boolean().optional(),
    // the chapter / video's own name, renamed in the lesson list
    title: z.string().trim().min(1).max(200).optional(),
    // "What I studied": the user's note on the lesson, which "Match to syllabus" reads
    notes: z.string().max(5000).nullish(),
    // what the lesson covers (fetched for Nicos Weg, else written by the user)
    description: z.string().trim().max(2000).nullish(),
  })
  .refine((d) => d.done !== undefined || d.title !== undefined || d.notes !== undefined || d.description !== undefined, {
    message: "Nothing to update",
  });

learningRouter.patch("/sources/:id/units/:unitId", async (req, res) => {
  const parsed = unitPatchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: z.prettifyError(parsed.error) });

  const unit = await prisma.studySourceUnit.findFirst({
    where: { id: req.params.unitId, source: { id: req.params.id, userId: req.userId } },
  });
  if (!unit) return res.status(404).json({ error: "Lesson not found" });

  const turningDone = parsed.data.done === true && unit.completedAt === null;
  const source = await prisma.$transaction(async (tx) => {
    await tx.studySourceUnit.update({
      where: { id: unit.id },
      data: {
        ...(parsed.data.done !== undefined
          ? { completedAt: parsed.data.done ? new Date() : null }
          : {}),
        ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
        ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes?.trim() || null } : {}),
        ...(parsed.data.description !== undefined ? { description: parsed.data.description || null } : {}),
      },
    });
    if (parsed.data.done !== undefined) {
      // the lesson's ticket task is the same fact (completion-sync.ts): ticking it here completes it there too
      await tx.roadmapTask.updateMany({
        where: { studySourceUnitId: unit.id, droppedAt: null },
        data: { completedAt: parsed.data.done ? new Date() : null },
      });
      // and so are the syllabus topics the user confirmed it covers (unit-topics.ts)
      await syncUnitLinks(tx, unit.id);
    }
    const units = await tx.studySourceUnit.findMany({ where: { sourceId: unit.sourceId } });
    const progress = unitProgress(units);
    if (turningDone) {
      // finished lessons count as streak activity
      await tx.studySourceLog.create({ data: { sourceId: unit.sourceId, delta: 1 } });
    }
    return tx.studySource.update({
      where: { id: unit.sourceId },
      data: { totalUnits: progress.total, completedUnits: progress.done },
      include: SOURCE_INCLUDE,
    });
  });
  res.json({ source: await sourceView(req.userId, source) });
});

const addUnitSchema = z.object({
  title: z.string().trim().min(1).max(200),
  notes: z.string().max(5000).nullish(),
});

/** "+ Add chapter / video": a lesson at the end of the list, for sources you log as you go. */
learningRouter.post("/sources/:id/units", async (req, res) => {
  const parsed = addUnitSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: z.prettifyError(parsed.error) });
  const existing = await prisma.studySource.findFirst({
    where: { id: req.params.id, userId: req.userId },
    include: { units: { select: { id: true, position: true, completedAt: true } } },
  });
  if (!existing) return res.status(404).json({ error: "Study source not found" });
  if (existing.units.length === 0 && existing.completedUnits > 0) {
    return res.status(400).json({ error: "This source counts progress without lessons — add its chapters instead" });
  }
  const position = existing.units.reduce((max, u) => Math.max(max, u.position), -1) + 1;
  const source = await prisma.$transaction(async (tx) => {
    await tx.studySourceUnit.create({
      data: { sourceId: existing.id, position, title: parsed.data.title, notes: parsed.data.notes?.trim() || null },
    });
    return tx.studySource.update({
      where: { id: existing.id },
      data: { totalUnits: existing.units.length + 1, completedUnits: existing.units.filter((u) => u.completedAt).length },
      include: SOURCE_INCLUDE,
    });
  });
  res.status(201).json({ source: await sourceView(req.userId, source) });
});

const matchSchema = z.object({ notes: z.string().max(5000).nullish() });

/**
 * "Match to syllabus": Claude reads the lesson's title, description and "What I studied" note and suggests the
 * syllabus topics it covers (syllabus-ai-match.ts). Suggestions only — nothing changes until the user confirms them
 * (PATCH …/topics). Replaces earlier unreviewed suggestions; confirmed and rejected topics are left alone.
 */
learningRouter.post("/sources/:id/units/:unitId/match", async (req, res) => {
  const parsed = matchSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: z.prettifyError(parsed.error) });
  if (!aiMatchAvailable()) return res.status(503).json({ error: "Syllabus matching isn't set up on this server" });
  const unit = await prisma.studySourceUnit.findFirst({
    where: { id: req.params.unitId, source: { id: req.params.id, userId: req.userId } },
    include: { source: { select: { title: true, level: true } }, topicLinks: true },
  });
  if (!unit) return res.status(404).json({ error: "Lesson not found" });
  const notes = parsed.data.notes !== undefined ? parsed.data.notes?.trim() || null : unit.notes;
  if (!notes?.trim() && !unit.description?.trim()) {
    return res.status(400).json({ error: "Write what you studied first" });
  }
  if (!takeMatchQuota(req.userId)) return res.status(429).json({ error: "That's a lot of matching — try again in a while" });

  const reviewed = new Set(unit.topicLinks.filter((l) => l.status !== "suggested").map((l) => l.syllabusItemId));
  const candidates = candidatesFor(await loadTopics(req.userId), unit.source.level).filter((t) => !reviewed.has(t.id));
  let suggestions;
  try {
    suggestions = await runAiMatch({ sourceTitle: unit.source.title, title: unit.title, description: unit.description, notes }, candidates);
  } catch (e) {
    if (e instanceof AiMatchError) return res.status(e.status).json({ error: e.message });
    throw e;
  }

  const source = await prisma.$transaction(async (tx) => {
    await tx.studySourceUnit.update({ where: { id: unit.id }, data: { notes, matchedAt: new Date() } });
    await tx.sourceUnitTopic.deleteMany({ where: { unitId: unit.id, status: "suggested" } });
    if (suggestions.length > 0) {
      await tx.sourceUnitTopic.createMany({
        data: suggestions.map((m) => ({ unitId: unit.id, syllabusItemId: m.id, status: "suggested" as const, origin: "ai" as const, confidence: m.confidence, reason: m.reason })),
      });
    }
    return tx.studySource.findUniqueOrThrow({ where: { id: unit.sourceId }, include: SOURCE_INCLUDE });
  });
  res.json({ source: await sourceView(req.userId, source), found: suggestions.length });
});

const topicIds = z.array(z.string().min(1)).max(50).default([]);
const topicsSchema = z
  .object({ confirm: topicIds, reject: topicIds, add: topicIds, remove: topicIds })
  .refine((d) => d.confirm.length + d.reject.length + d.add.length + d.remove.length > 0, { message: "Nothing to update" });

/** Review a lesson's topics: confirm / reject Claude's suggestions, add one by hand, remove one (unit-topics.ts). */
learningRouter.patch("/sources/:id/units/:unitId/topics", async (req, res) => {
  const parsed = topicsSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: z.prettifyError(parsed.error) });
  const unit = await prisma.studySourceUnit.findFirst({
    where: { id: req.params.unitId, source: { id: req.params.id, userId: req.userId } },
    select: { id: true, sourceId: true },
  });
  if (!unit) return res.status(404).json({ error: "Lesson not found" });
  const ids = [...new Set(Object.values(parsed.data).flat())];
  const owned = await prisma.syllabusItem.count({ where: { id: { in: ids }, userId: req.userId } });
  if (owned !== ids.length) return res.status(400).json({ error: "Unknown syllabus topic" });

  const source = await prisma.$transaction(async (tx) => {
    await changeUnitTopics(tx, req.userId, unit.id, parsed.data);
    return tx.studySource.findUniqueOrThrow({ where: { id: unit.sourceId }, include: SOURCE_INCLUDE });
  }, { timeout: 15_000 });
  res.json({ source: await sourceView(req.userId, source) });
});

const progressSchema = z.object({ delta: z.int().min(-50).max(50).default(1) });

learningRouter.post("/sources/:id/progress", async (req, res) => {
  const parsed = progressSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: z.prettifyError(parsed.error) });

  const existing = await prisma.studySource.findFirst({
    where: { id: req.params.id, userId: req.userId },
    include: { units: { select: { id: true }, take: 1 } },
  });
  if (!existing) return res.status(404).json({ error: "Study source not found" });
  if (existing.units.length > 0) {
    return res.status(400).json({ error: "This source tracks lessons — use the lesson checkboxes" });
  }

  const { delta } = parsed.data;
  const next = Math.max(
    0,
    Math.min(existing.completedUnits + delta, existing.totalUnits ?? Infinity),
  );
  const [source] = await prisma.$transaction([
    prisma.studySource.update({
      where: { id: existing.id },
      data: { completedUnits: next },
      include: SOURCE_INCLUDE,
    }),
    // only forward progress counts as streak activity
    ...(delta > 0
      ? [prisma.studySourceLog.create({ data: { sourceId: existing.id, delta } })]
      : []),
  ]);
  res.json({ source: await sourceView(req.userId, source) });
});

learningRouter.delete("/sources/:id", async (req, res) => {
  const source = await prisma.studySource.findFirst({
    where: { id: req.params.id, userId: req.userId },
    include: { files: true },
  });
  if (!source) return res.status(404).json({ error: "Study source not found" });

  // DB rows cascade with the source; the bytes on disk don't
  for (const file of source.files) {
    await deleteStoredFile(req.userId, file.storedName);
  }
  await prisma.studySource.delete({ where: { id: source.id } });
  res.status(204).end();
});

// ── activity feed ──
// StudySourceLog exists purely for the streak — it's written for BOTH a unit
// completion and a manual +1 (see PATCH /sources/:id/units/:unitId and POST
// /sources/:id/progress above). Displaying it here too would double up every
// unit completion, so the feed only reads StudySourceLog for sources that
// have no units at all (the manual, open-ended ones); unit-backed sources
// show their StudySourceUnit completions instead.
//
// Milestones only (turn 10a) — no more per-link "Saved: X" spam, since
// links are now ordinary StudySource rows added one at a time through the
// normal Add-source flow (the old spam came from seeding 16 SavedLink rows
// at once, a concept that no longer exists). No filter-chip dimension
// either — the redesigned panel is just "Recent activity" + "View all",
// not the old all/lessons/links tab row.

interface FeedEntry {
  id: string;
  at: Date;
  kind: "lesson" | "manual" | "added" | "completed";
  sourceId: string | null;
  sourceTitle: string | null;
  title: string;
  notes: string | null;
}

const FEED_PAGE_SIZE = 20;

learningRouter.get("/sources/activity", async (req, res) => {
  const cursorParsed = z.iso.datetime().safeParse(req.query.cursor);
  const cursor = cursorParsed.success ? new Date(cursorParsed.data) : new Date();

  const [units, logs, added] = await Promise.all([
    prisma.studySourceUnit.findMany({
      where: { source: { userId: req.userId }, completedAt: { lt: cursor } },
      orderBy: { completedAt: "desc" },
      take: FEED_PAGE_SIZE,
      include: { source: { select: { id: true, title: true, completedUnits: true, totalUnits: true } } },
    }),
    prisma.studySourceLog.findMany({
      where: {
        source: { userId: req.userId, units: { none: {} } },
        loggedAt: { lt: cursor },
        delta: { gt: 0 },
      },
      orderBy: { loggedAt: "desc" },
      take: FEED_PAGE_SIZE,
      include: { source: { select: { id: true, title: true, completedUnits: true, totalUnits: true } } },
    }),
    prisma.studySource.findMany({
      where: { userId: req.userId, createdAt: { lt: cursor } },
      orderBy: { createdAt: "desc" },
      take: FEED_PAGE_SIZE,
      select: { id: true, title: true, createdAt: true },
    }),
  ]);

  // A unit/log completion that leaves its source at 100% is shown as a
  // "completed" milestone (trophy icon) instead of a plain progress tick —
  // read from the source's own current completedUnits/totalUnits, not a
  // reconstructed history, so it's an honest "this source is done" signal
  // rather than a precise "this was the exact unit that crossed 100%" one.
  const isNowComplete = (s: { completedUnits: number; totalUnits: number | null }) =>
    s.totalUnits !== null && s.totalUnits > 0 && s.completedUnits >= s.totalUnits;

  const entries: FeedEntry[] = [
    ...units
      .filter((u) => u.completedAt !== null)
      .map((u) => ({
        id: `unit:${u.id}`,
        at: u.completedAt as Date,
        kind: (isNowComplete(u.source) ? "completed" : "lesson") as FeedEntry["kind"],
        sourceId: u.source.id,
        sourceTitle: u.source.title,
        title: u.title,
        notes: u.notes,
      })),
    ...logs.map((l) => ({
      id: `log:${l.id}`,
      at: l.loggedAt,
      kind: (isNowComplete(l.source) ? "completed" : "manual") as FeedEntry["kind"],
      sourceId: l.source.id,
      sourceTitle: l.source.title,
      title: `Logged ${l.delta} lesson${l.delta === 1 ? "" : "s"}`,
      notes: null,
    })),
    ...added.map((s) => ({
      id: `added:${s.id}`,
      at: s.createdAt,
      kind: "added" as const,
      sourceId: s.id,
      sourceTitle: s.title,
      title: `Added ${s.title}`,
      notes: null,
    })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, FEED_PAGE_SIZE);

  const nextCursor = entries.length === FEED_PAGE_SIZE ? entries[entries.length - 1]!.at.toISOString() : null;
  res.json({ entries, nextCursor });
});

// ── self-tests ──
// Session-engine tests: authored A1–B1 bank questions mixed with questions
// generated from the user's own vocabulary. Deliberately independent of the
// review system: nothing here writes ReviewLog, SR fields, or the vault.
// Answers ship to the client (fill-blank feedback needs them) and results are
// self-reported — same trust model as before; you can only cheat yourself.

const quizSchema = z.object({
  size: z.int().min(5).max(30).default(12),
  // Plan journey checkpoint (1 = after station 7, 2 = 14, 3 = 21): a mixed test scoped to that checkpoint's seven
  // stations (checkpoint.ts) at `level` (default: the active level). Never gates anything.
  checkpointIndex: z.int().min(1).max(3).optional(),
  level: LEVEL.optional(),
});

const RECENT_RESULTS_FOR_EXCLUSION = 5;

learningRouter.post("/quiz", async (req, res) => {
  const parsed = quizSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: z.prettifyError(parsed.error) });

  const [syllabusRows, recentResults, words] = await Promise.all([
    prisma.syllabusItem.findMany({
      where: { userId: req.userId },
      select: { level: true, completedAt: true },
    }),
    prisma.selfTestResult.findMany({
      where: { userId: req.userId },
      orderBy: { takenAt: "desc" },
      take: RECENT_RESULTS_FOR_EXCLUSION,
      select: { score: true, total: true, questionIds: true },
    }),
    prisma.word.findMany({
      // meaning only — IPA/grammar metadata never reaches the quiz
      where: { userId: req.userId, meaning: { not: null } },
      select: { id: true, headword: true, meaning: true, lesson: true, level: true },
    }),
  ]);

  const levels = (["a1", "a2", "b1"] as const).map((level) => {
    const inLevel = syllabusRows.filter((r) => r.level === level);
    const done = inLevel.filter((r) => r.completedAt !== null).length;
    return {
      total: inLevel.length,
      percent: inLevel.length === 0 ? 0 : Math.round((done / inLevel.length) * 100),
    };
  });
  const states = levelStates(levels);
  const activeLevel = (["a1", "a2", "b1"] as const)[Math.max(0, states.indexOf("active"))];

  const excludeIds = new Set<string>();
  for (const r of recentResults) {
    if (Array.isArray(r.questionIds)) {
      for (const id of r.questionIds) if (typeof id === "string") excludeIds.add(id);
    }
  }

  if (parsed.data.checkpointIndex) {
    const level = parsed.data.level ?? activeLevel;
    const items = await prisma.syllabusItem.findMany({
      where: { userId: req.userId, level },
      select: { id: true, level: true, theme: true, sortOrder: true, masteryState: true, skippedAt: true },
    });
    const stations = checkpointStations(deriveStations(items, level), parsed.data.checkpointIndex as 1 | 2 | 3);
    const size = parsed.data.size;
    const bank = checkpointBank(QUESTION_BANK, stations, level, size - Math.round(size / 3));
    const levelWords = words.filter((w) => w.level === level);
    const questions = buildSession({
      bank: bank.questions,
      words: (levelWords.length >= 4 ? levelWords : words).map((w) => ({ ...w, meaning: w.meaning as string })),
      activeLevel: level,
      recentPercents: [],
      excludeIds: new Set(),
      size,
    });
    return res.json({
      questions,
      level,
      checkpoint: { index: parsed.data.checkpointIndex, stations: stations.map((s) => s.theme), scopedQuestions: bank.scoped },
    });
  }

  const questions = buildSession({
    bank: QUESTION_BANK,
    words: words.map((w) => ({ ...w, meaning: w.meaning as string })),
    activeLevel,
    recentPercents: recentResults.filter((r) => r.total > 0).map((r) => (r.score / r.total) * 100),
    excludeIds,
    size: parsed.data.size,
  });
  res.json({ questions, level: activeLevel });
});

const genderDrillSchema = z.object({
  size: z.int().min(1).max(20).default(6),
  // Words "Drill now": this word goes first (if it's a noun with a known article)
  wordId: z.string().optional(),
  // Stats "Drill the shaky ones": only strength 1–2
  shakyOnly: z.boolean().default(false),
});

/** Gender drill words (Stats Drill modal / Words "Drill now"): nouns with a known article, weakest first. */
learningRouter.post("/quiz/gender-drill", async (req, res) => {
  const parsed = genderDrillSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: z.prettifyError(parsed.error) });

  const [rows, grades] = await Promise.all([
    prisma.word.findMany({
      where: { userId: req.userId, meaning: { not: null } },
      select: { id: true, headword: true, meaning: true, grammar: true, srInterval: true, leech: true },
    }),
    lastGrades(req.userId),
  ]);
  const candidates = rows
    .map((w) => ({ ...w, genus: isPhraseHeadword(w.headword, w.meaning) ? null : deriveGenus(w.grammar), strength: strength(w, grades.get(w.id) ?? null) }))
    .filter((w) => !parsed.data.shakyOnly || w.strength === 1 || w.strength === 2);
  const first = parsed.data.wordId ? candidates.find((w) => w.id === parsed.data.wordId && w.genus) : undefined;
  const rest = pickGenderDrill(candidates.filter((w) => w.id !== first?.id), parsed.data.size - (first ? 1 : 0));
  res.json({
    words: [...(first ? [first] : []), ...rest].map((w) => ({ wordId: w.id, headword: w.headword, meaning: w.meaning, article: w.genus })),
  });
});

const listenTypeSchema = z.object({ size: z.int().min(1).max(20).default(8) });

/** Listen & type: hear a word, type it. Words with a recording first; the rest play via the TTS fallback. */
learningRouter.post("/quiz/listen-type", async (req, res) => {
  const parsed = listenTypeSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: z.prettifyError(parsed.error) });
  const rows = await prisma.word.findMany({
    where: { userId: req.userId, meaning: { not: null } },
    select: { id: true, headword: true, meaning: true, audioPath: true },
  });
  const shuffled = rows.map((w) => ({ w, r: Math.random() })).sort((a, b) => Number(!!b.w.audioPath) - Number(!!a.w.audioPath) || a.r - b.r);
  res.json({
    words: shuffled.slice(0, parsed.data.size).map(({ w }) => ({
      wordId: w.id,
      headword: w.headword,
      meaning: w.meaning,
      // always with the TTS fallback: it also covers a recording whose file is missing on this machine
      audioUrl: `/api/words/${w.id}/audio?fallback=tts`,
    })),
  });
});

learningRouter.get("/quiz/results", async (req, res) => {
  const [results, all] = await Promise.all([
    prisma.selfTestResult.findMany({
      where: { userId: req.userId },
      orderBy: { takenAt: "desc" },
      take: 20,
    }),
    prisma.selfTestResult.findMany({
      where: { userId: req.userId },
      orderBy: { takenAt: "asc" },
      select: { kind: true, score: true, total: true, breakdown: true, typeBreakdown: true, answers: true, checkpointIndex: true, level: true, takenAt: true },
    }),
  ]);
  const percents = all.filter((r) => r.total > 0).map((r) => (r.score / r.total) * 100);
  const allBreakdowns = all.flatMap((r) =>
    Array.isArray(r.breakdown) ? (r.breakdown as { topic: string; correct: number; total: number }[]) : [],
  );
  // Self-tests entry screen's footer strip — all-time, not date-scoped like
  // Weekly/Monthly Review's weakAreas
  const weakestTopics = weakAreasFromBreakdowns(allBreakdowns).filter((w) => w.total > 0);

  res.json({
    results,
    testsTaken: all.length,
    best: percents.length ? Math.round(Math.max(...percents)) : null,
    avg: percents.length
      ? Math.round(percents.reduce((a, b) => a + b, 0) / percents.length)
      : null,
    weakestTopics: weakestTopics.slice(0, 2),
    // Checkpoint tiles: Multiple choice · Fill-in · Gender drill · Listen & type, over the last 20 tests
    scores: selfTestScores(all.slice(-20)),
    // Stats Articles tile / Words der·die·das tile, from every gender-drill answer
    articles: articleAccuracy(all.flatMap((r) => (r.kind === "gender_drill" && Array.isArray(r.answers) ? (r.answers as unknown as DrillAnswer[]) : []))),
    // latest score per (level, checkpoint) for the exam schedule cards
    checkpoints: Object.values(
      Object.fromEntries(
        all
          .filter((r) => r.kind === "checkpoint" && r.checkpointIndex !== null)
          .map((r) => [`${r.level}:${r.checkpointIndex}`, { level: r.level, index: r.checkpointIndex, score: r.score, total: r.total, takenAt: r.takenAt }]),
      ),
    ),
  });
});

const resultSchema = z
  .object({
    score: z.int().min(0).max(100),
    total: z.int().min(1).max(100),
    kind: z.enum(["vocab", "mixed", "gender_drill", "listen_type", "checkpoint"]).default("mixed"),
    checkpointIndex: z.int().min(1).max(3).nullish(),
    typeBreakdown: z
      .array(z.object({ type: z.enum(["mcq", "fill_blank", "true_false"]), correct: z.int().min(0).max(100), total: z.int().min(1).max(100) }))
      .max(3)
      .optional(),
    // gender_drill: one row per word asked
    answers: z
      .array(z.object({ wordId: z.string().max(40), article: z.enum(["der", "die", "das"]), picked: z.enum(["der", "die", "das"]) }))
      .max(20)
      .optional(),
    level: LEVEL.nullish(),
    // asked question ids, excluded from the next few sessions (capped so a
    // hostile client can't bloat the Json column)
    questionIds: z.array(z.string().max(80)).max(60).optional(),
    breakdown: z
      .array(
        z.object({
          topic: z.string().max(60),
          level: LEVEL,
          skill: CORE_SKILL.optional(),
          correct: z.int().min(0).max(100),
          total: z.int().min(1).max(100),
        }),
      )
      .max(30)
      .optional(),
    direction: DIRECTION.default("de_to_meaning"),
    lesson: z.string().min(1).nullish(),
  })
  .refine((r) => r.score <= r.total, { message: "score cannot exceed total" })
  .refine((r) => (r.kind === "checkpoint") === (r.checkpointIndex != null), { message: "checkpointIndex goes with kind checkpoint" });

learningRouter.post("/quiz/results", async (req, res) => {
  const parsed = resultSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: z.prettifyError(parsed.error) });

  const { questionIds, breakdown, typeBreakdown, answers, ...rest } = parsed.data;
  const result = await prisma.selfTestResult.create({
    data: {
      userId: req.userId,
      ...rest,
      level: rest.level ?? null,
      lesson: rest.lesson ?? null,
      checkpointIndex: rest.checkpointIndex ?? null,
      questionIds: questionIds ?? undefined,
      breakdown: breakdown ?? undefined,
      typeBreakdown: typeBreakdown ?? undefined,
      answers: answers ?? undefined,
    },
  });
  // A wrong article flags the word as shaky. (README: "N go back into tomorrow's review" — but self-tests never
  // write SR fields, which live in the Obsidian vault, so the honest version is the app-only shaky flag.)
  const missed = (answers ?? []).filter((a) => a.picked !== a.article).map((a) => a.wordId);
  if (rest.kind === "gender_drill" && missed.length > 0) {
    await prisma.word.updateMany({ where: { userId: req.userId, id: { in: missed } }, data: { leech: true } });
  }
  res.status(201).json({ result, flaggedShaky: missed.length });
});

// "Add to notebook" — a self-test question has no stored link to a syllabus
// item (BankQuestion only carries a `topic` slug like "numbers-time", not a
// syllabusItemId), so this matches by word-overlap between the topic slug
// and the level's station (theme) names. Ambiguous or zero-overlap topics
// return candidates instead of guessing — the client shows a small picker.
const tokenize = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9äöüß]+/g, " ").split(" ").filter(Boolean));

const notebookSchema = z.object({
  level: LEVEL,
  topic: z.string().trim().min(1).max(60),
  questionPrompt: z.string().trim().min(1).max(500),
  explanation: z.string().trim().max(1000).nullish(),
  // set on a second call once the client's picker resolves an ambiguous match
  theme: z.string().trim().min(1).max(100).nullish(),
});

learningRouter.post("/quiz/notebook", async (req, res) => {
  const parsed = notebookSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: z.prettifyError(parsed.error) });
  const { level, topic, questionPrompt, explanation, theme } = parsed.data;

  const levelItems = await prisma.syllabusItem.findMany({
    where: { userId: req.userId, level },
    orderBy: { sortOrder: "asc" },
    select: { id: true, theme: true, completedAt: true },
  });

  let targetTheme = theme ?? null;
  if (!targetTheme) {
    const topicTokens = tokenize(topic);
    const themes = [...new Set(levelItems.map((i) => i.theme).filter((t): t is string => !!t))];
    const scored = themes
      .map((t) => ({ theme: t, score: [...topicTokens].filter((tok) => tokenize(t).has(tok)).length }))
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score);
    if (scored.length === 0 || (scored.length > 1 && scored[0]!.score === scored[1]!.score)) {
      return res.json({ matched: false, candidates: themes });
    }
    targetTheme = scored[0]!.theme;
  }

  const inStation = levelItems.filter((i) => i.theme === targetTheme);
  if (inStation.length === 0) return res.status(404).json({ error: "No station with that theme" });
  // the item currently being worked on — first incomplete, else the last one
  const target = inStation.find((i) => i.completedAt === null) ?? inStation[inStation.length - 1]!;

  const existing = await prisma.syllabusItem.findUniqueOrThrow({ where: { id: target.id }, select: { examples: true } });
  const entry = `[Self-test] ${questionPrompt}${explanation ? `\n${explanation}` : ""}`;
  const examples = existing.examples ? `${existing.examples}\n\n${entry}` : entry;

  const item = await prisma.syllabusItem.update({
    where: { id: target.id },
    data: { examples },
    include: { files: true },
  });
  res.json({ matched: true, item });
});

// ── exam gate — the real, gating final exam per CEFR level (see
// services/learning/exam.ts's doc comment for how this differs from the
// self-reported/client-scored practice quiz above: answers never reach the
// client, submissions are re-scored server-side against the stored bank). ──

const LEVELS_ORDER = ["a1", "a2", "b1"] as const;

/** Same syllabus-percent computation the /quiz route above uses, reused
 * here to find the user's current active level and to refuse starting an
 * exam for any level that isn't it (can't skip ahead, can't re-take one
 * that's already behind you). */
async function activeLevelFor(userId: string) {
  const syllabusRows = await prisma.syllabusItem.findMany({
    where: { userId },
    select: { level: true, completedAt: true },
  });
  const levels = LEVELS_ORDER.map((level) => {
    const inLevel = syllabusRows.filter((r) => r.level === level);
    const done = inLevel.filter((r) => r.completedAt !== null).length;
    return {
      total: inLevel.length,
      percent: inLevel.length === 0 ? 0 : Math.round((done / inLevel.length) * 100),
    };
  });
  const examGate = await examGateForUser(userId);
  const states = levelStatesWithExamGate(levels, examGate);
  return LEVELS_ORDER[Math.max(0, states.indexOf("active"))]!;
}

learningRouter.get("/exam/status", async (req, res) => {
  const activeLevel = await activeLevelFor(req.userId);
  const [attempts, user] = await Promise.all([
    prisma.examAttempt.findMany({
      where: { userId: req.userId, level: activeLevel },
      orderBy: { startedAt: "desc" },
    }),
    prisma.user.findUniqueOrThrow({ where: { id: req.userId }, select: { examTargetDate: true } }),
  ]);
  const real = attempts.filter((a) => a.mode === "real");
  const gate = canAttemptExam(real.map((a) => ({ startedAt: a.startedAt, passed: a.passed })));
  res.json({
    level: activeLevel,
    ...gate,
    lastAttempt: real[0] ?? null,
    lastMockAttempt: attempts.find((a) => a.mode === "mock") ?? null,
    examTargetDate: user.examTargetDate ? user.examTargetDate.toISOString().slice(0, 10) : null,
    suggestedMockDate: suggestedMockDate(user.examTargetDate),
    // full history (already fetched above for lastAttempt/gate) — Stats'
    // exam-attempt trend, most-recent first, same order as lastAttempt
    attempts,
    timeLimitMinutes: EXAM_TIME_LIMIT_MINUTES,
    cooldownDays: EXAM_ATTEMPT_COOLDOWN_DAYS,
    passThreshold: EXAM_PASS_THRESHOLD,
    sectionCounts: examSectionCounts(activeLevel),
  });
});

const startSchema = z.object({ mode: z.enum(["real", "mock"]).default("real") });

learningRouter.post("/exam/start", async (req, res) => {
  const parsedStart = startSchema.safeParse(req.body ?? {});
  if (!parsedStart.success) return res.status(400).json({ error: z.prettifyError(parsedStart.error) });
  const mode = parsedStart.data.mode;
  const activeLevel = await activeLevelFor(req.userId);
  // A mock exam is practice: no 7-day lock, available even after passing.
  if (mode === "real") {
    const attempts = await prisma.examAttempt.findMany({
      where: { userId: req.userId, level: activeLevel, mode: "real" },
      select: { startedAt: true, passed: true },
    });
    const gate = canAttemptExam(attempts);
    if (!gate.allowed) {
      return res.status(409).json({ error: `Cannot start exam: ${gate.reason}`, ...gate });
    }
  }

  if (!levelHasExamContent(activeLevel)) {
    return res.status(404).json({ error: `No exam content for level ${activeLevel} yet` });
  }
  const choiceSeed = randomUUID();
  const attempt = await prisma.examAttempt.create({
    data: { userId: req.userId, level: activeLevel, mode, choiceSeed },
  });
  const questions = buildExamSession(activeLevel, choiceSeed);
  res.status(201).json({ attemptId: attempt.id, level: activeLevel, mode, questions, timeLimitMinutes: EXAM_TIME_LIMIT_MINUTES });
});

/** A listening question's clip for an attempt: the transcript through the cached Edge TTS path. */
learningRouter.get("/exam/:id/audio/:qid", async (req, res) => {
  const attempt = await prisma.examAttempt.findFirst({ where: { id: req.params.id, userId: req.userId }, select: { level: true } });
  if (!attempt) return res.status(404).json({ error: "Exam attempt not found" });
  const transcript = examAudioTranscript(attempt.level, req.params.qid);
  if (!transcript) return res.status(404).json({ error: "This question has no audio" });
  const audioPath = await listeningAudioFor(transcript);
  if (!audioPath) return res.status(503).json({ error: "The recording could not be generated. Please try again shortly." });
  res.type("audio/mpeg").setHeader("Cache-Control", "private, max-age=31536000, immutable").sendFile(audioPath);
});

/** Fallback when the clip can't be played (no sound, TTS outage): the transcript as text. */
learningRouter.get("/exam/:id/transcript/:qid", async (req, res) => {
  const attempt = await prisma.examAttempt.findFirst({ where: { id: req.params.id, userId: req.userId }, select: { level: true } });
  if (!attempt) return res.status(404).json({ error: "Exam attempt not found" });
  const transcript = examAudioTranscript(attempt.level, req.params.qid);
  if (!transcript) return res.status(404).json({ error: "This question has no audio" });
  res.json({ transcript });
});

const submitSchema = z.object({
  answers: z
    .array(z.object({ qid: z.string(), answer: z.union([z.string(), z.number(), z.boolean()]) }))
    .max(200),
});

learningRouter.post("/exam/:id/submit", async (req, res) => {
  const parsed = submitSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: z.prettifyError(parsed.error) });

  const attempt = await prisma.examAttempt.findFirst({ where: { id: req.params.id, userId: req.userId } });
  if (!attempt) return res.status(404).json({ error: "Exam attempt not found" });
  if (attempt.submittedAt) return res.status(409).json({ error: "This attempt was already submitted" });

  const result = scoreExam(attempt.level, parsed.data.answers, attempt.choiceSeed);
  const updated = await prisma.examAttempt.update({
    where: { id: attempt.id },
    data: {
      submittedAt: new Date(),
      score: result.score,
      total: result.total,
      // a mock never counts as a pass (it can't unlock the next level); the score still says how it went
      passed: attempt.mode === "mock" ? null : result.passed,
      sectionBreakdown: result.sectionBreakdown as unknown as Prisma.InputJsonValue,
    },
  });
  res.json({ attempt: updated, wouldHavePassed: result.passed });
});
