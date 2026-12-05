import { playAuthedAudio, preloadAuthedAudio } from "../lib/playAudio";
import type {
  ActivityFeedResponse,
  ActivitySummary,
  Application,
  ApplicationDetail,
  ApplicationPhrase,
  WallNote,
  CuratedPhrase,
  ApplicationStats,
  ApplicationStatus,
  Cv,
  CvKind,
  DashboardData,
  ExamAttempt,
  ExamQuestionPublic,
  ExamStatus,
  Grade,
  GradePreview,
  CefrLevel,
  Note,
  NotebookLinkResult,
  NotesFeedResponse,
  PlaylistFetchOutcome,
  Portal,
  ProgressPeriod,
  ProgressResponse,
  QuizResultsResponse,
  GoetheReadiness,
  JobPreview,
  ReviewHistoryEntry,
  ReviewStats,
  RoadmapJournalTask,
  RoadmapMonthlyReview,
  RoadmapSkill,
  RoadmapStatus,
  CapacityUpdate,
  DailyJournal,
  RoadmapTask,
  RoadmapExtra,
  SourcePreview,
  RoadmapTodayResponse,
  RoadmapWeeklyReview,
  RoadmapWeekResponse,
  RoutePace,
  SelfTestResult,
  SessionQuestion,
  StudySource,
  StudySourceType,
  StudySourceUnitLabel,
  SyllabusCategory,
  SyllabusItem,
  SyllabusResponse,
  SyllabusWorkspace,
  SyllabusMistakeCategory,
  SyllabusMistakeSummary,
  TopicBreakdown,
  UploadedFileMeta,
  User,
  VaultStatus,
  WeakWord,
  Word,
  WordFamilyMember, NoteCategory } from "./types";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function handleUnauthorized(res: Response): void {
  if (res.status === 401 && getToken()) {
    clearSession();
    window.location.href = "/login";
  }
}

async function throwApiError(res: Response): Promise<never> {
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  throw new ApiError(res.status, body.error ?? `Request failed (${res.status})`);
}

/**
 * Random per-tab id, sent with every write (X-Client-Id) and when opening the
 * live-sync stream, so the server doesn't echo a tab's own changes back to it.
 * See hooks/useLiveSync.ts.
 */
// crypto.randomUUID only exists in secure contexts; the plain-HTTP IP mirror
// (deploy/Caddyfile) isn't one, and this only needs to be unique per user.
export const CLIENT_ID = Math.random().toString(36).slice(2) + Date.now().toString(36);

export function getToken(): string | null {
  return localStorage.getItem("token");
}

export function setSession(token: string, user: User, isDemo = false) {
  localStorage.setItem("token", token);
  localStorage.setItem("user", JSON.stringify(user));
  if (isDemo) localStorage.setItem("isDemo", "1");
  else localStorage.removeItem("isDemo");
}

export function clearSession() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  localStorage.removeItem("isDemo");
}

// Set only via the demo-login fallback in RequireAuth (main.tsx) — drives
// DemoBanner so a visitor who lands on the public demo mid-window isn't
// confused into thinking they're in a private, logged-in account.
export function isDemoSession(): boolean {
  return localStorage.getItem("isDemo") === "1";
}

export function getUser(): User | null {
  const raw = localStorage.getItem("user");
  return raw ? (JSON.parse(raw) as User) : null;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "X-Client-Id": CLIENT_ID,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  handleUnauthorized(res);
  if (!res.ok) {
    await throwApiError(res);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

async function requestBlob(path: string): Promise<Blob> {
  const token = getToken();
  const res = await fetch(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  handleUnauthorized(res);
  if (!res.ok) {
    await throwApiError(res);
  }
  return res.blob();
}

export const api = {
  // trustDevice: "Trust this device" was ticked; the response then carries a deviceToken (lib/trustedAccounts.ts)
  register: (data: { email: string; password: string; name: string; trustDevice?: boolean }) =>
    request<{ token: string; user: User; deviceToken?: string }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  login: (data: { email: string; password: string; trustDevice?: boolean }) =>
    request<{ token: string; user: User; deviceToken?: string }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  // One-click sign-in on a trusted device; the server rotates the token, so store the returned one.
  deviceLogin: (deviceToken: string) =>
    request<{ token: string; user: User; deviceToken: string }>("/api/auth/device-login", {
      method: "POST",
      body: JSON.stringify({ deviceToken }),
    }),
  forgetDevice: (deviceToken: string) =>
    request<void>("/api/auth/device-forget", { method: "POST", body: JSON.stringify({ deviceToken }) }),
  revokeAllDevices: () => request<{ revoked: number }>("/api/auth/devices/revoke-all", { method: "POST" }),
  // 404s unless the server runs in (local-only) demo mode — see RequireAuth in
  // main.tsx, which is the only caller and only in dev builds.
  demoLogin: () =>
    request<{ token: string; user: User; isDemo: true }>("/api/auth/demo-login", { method: "POST" }),
  syllabusAudio: (id: string) => requestBlob(`/api/learning/syllabus/${id}/audio`),

  // Faceting/search/grouping all happen client-side now (the shelves UI
  // needs the whole set in memory for cross-filtered facet counts anyway)
  // — this always fetches the full vault, no query params.
  words: () => request<{ words: Word[] }>("/api/words"),
  wordsMeta: () => request<{ lessons: { lesson: string; count: number }[] }>("/api/words/meta"),
  addWords: (words: string[], lesson?: string, classification?: { level?: CefrLevel }) =>
    request<{ words: Word[]; rejected: { word: string; reason: "loanword" | "not-german" }[] }>("/api/words", {
      method: "POST",
      body: JSON.stringify({ words, ...(lesson ? { lesson } : {}), ...classification }),
    }),
  updateWord: (
    id: string,
    data: Partial<
      Pick<Word, "meaning" | "ipa" | "grammar" | "example" | "lesson" | "level" | "leech" | "starred">
    >,
  ) => request<{ word: Word }>(`/api/words/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteWord: (id: string) => request<void>(`/api/words/${id}`, { method: "DELETE" }),
  wordFamily: (id: string) => request<{ members: WordFamilyMember[] }>(`/api/words/${id}/family`),

  reviewQueue: () => request<{ due: Word[]; fresh: Word[]; shaky: Word[] }>("/api/reviews/queue"),
  /** Reverts the word's latest grade (review session Undo). */
  undoReview: (wordId: string) => request<{ word: Word }>(`/api/reviews/${wordId}/undo`, { method: "POST", body: "{}" }),
  gradeWord: (wordId: string, grade: Grade) =>
    request<{ next: { due: string; interval: number; ease: number }; word: Word }>(`/api/reviews/${wordId}`, {
      method: "POST",
      body: JSON.stringify({ grade }),
    }),
  reviewPreview: (wordId: string) => request<GradePreview>(`/api/reviews/${wordId}/preview`),
  reviewHistory: (limit?: number) =>
    request<{ entries: ReviewHistoryEntry[] }>(`/api/reviews/history${limit ? `?limit=${limit}` : ""}`),
  reviewWeakWords: (limit?: number) =>
    request<{ words: WeakWord[] }>(`/api/reviews/weak-words${limit ? `?limit=${limit}` : ""}`),
  reviewStats: () => request<ReviewStats>("/api/reviews/stats"),

  dashboard: () => request<DashboardData>("/api/dashboard"),

  vaultStatus: () => request<VaultStatus>("/api/vault/status"),
  vaultLink: (path: string) =>
    request<{ vaultPath: string; wordCount: number; notesWritten: number }>("/api/vault/link", {
      method: "POST",
      body: JSON.stringify({ path }),
    }),
  vaultUnlink: () => request<{ ok: boolean }>("/api/vault/unlink", { method: "POST" }),
  vaultSyncNow: () => request<{ wordCount: number; notesWritten: number }>("/api/vault/sync", { method: "POST" }),
  vaultSettings: (data: { writeNotes: boolean }) =>
    request<{ writeNotes: boolean; notesWritten: number }>("/api/vault/settings", { method: "PATCH", body: JSON.stringify(data) }),

  deleteFile: (id: string) => request<void>(`/api/files/${id}`, { method: "DELETE" }),

  cvs: () => request<{ cvs: Cv[] }>("/api/cvs"),
  cv: (id: string) => request<{ cv: Cv }>(`/api/cvs/${id}`),
  addCv: (data: { title: string; kind: CvKind; fileId: string }) =>
    request<{ cv: Cv }>("/api/cvs", { method: "POST", body: JSON.stringify(data) }),
  updateCv: (id: string, data: Partial<{ title: string; kind: CvKind }>) =>
    request<{ cv: Cv }>(`/api/cvs/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  addCvVersion: (id: string, fileId: string) =>
    request<{ cv: Cv }>(`/api/cvs/${id}/versions`, { method: "POST", body: JSON.stringify({ fileId }) }),
  makeDefaultCv: (id: string) => request<{ cv: Cv }>(`/api/cvs/${id}/default`, { method: "POST" }),
  deleteCv: (id: string) => request<void>(`/api/cvs/${id}`, { method: "DELETE" }),

  applications: () => request<{ applications: Application[] }>("/api/applications"),
  applicationStats: () => request<{ stats: ApplicationStats }>("/api/applications/stats"),
  application: (id: string) =>
    request<{ application: ApplicationDetail; suggestedPhrases: CuratedPhrase[] }>(`/api/applications/${id}`),
  fetchJobPreview: (url: string) =>
    request<{ fetched: boolean; data: JobPreview | null }>("/api/applications/fetch-preview", {
      method: "POST",
      body: JSON.stringify({ url }),
    }),
  addApplication: (data: Partial<Application> & { company: string; role: string }) =>
    request<{ application: Application }>("/api/applications", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  updateApplication: (id: string, data: Partial<Omit<Application, "id" | "cv" | "_count">>) =>
    request<{ application: Application }>(`/api/applications/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  moveApplication: (id: string, status: ApplicationStatus, index: number) =>
    request<{ applications: Application[] }>(`/api/applications/${id}/move`, {
      method: "PATCH",
      body: JSON.stringify({ status, index }),
    }),
  deleteApplication: (id: string) => request<void>(`/api/applications/${id}`, { method: "DELETE" }),
  addApplicationEvent: (
    id: string,
    data: { type: "note" | "interview" | "follow_up"; note?: string; occurredAt?: string },
  ) =>
    request<{ event: ApplicationDetail["events"][number] }>(`/api/applications/${id}/events`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  deleteApplicationEvent: (id: string, eventId: string) =>
    request<void>(`/api/applications/${id}/events/${eventId}`, { method: "DELETE" }),
  addApplicationPhrase: (id: string, text: string) =>
    request<{ phrase: ApplicationPhrase }>(`/api/applications/${id}/phrases`, { method: "POST", body: JSON.stringify({ text }) }),
  deleteApplicationPhrase: (id: string, phraseId: string) =>
    request<void>(`/api/applications/${id}/phrases/${phraseId}`, { method: "DELETE" }),

  learningSyllabus: () => request<SyllabusResponse>("/api/learning/syllabus"),
  syllabusWorkspace: (id: string) => request<SyllabusWorkspace>(`/api/learning/syllabus/${id}/workspace`),
  submitSyllabusExercise: (
    id: string,
    answer: string,
    mistakeCategory?: SyllabusMistakeCategory | null,
    rubricAssessment?: { taskFulfilled: boolean; grammarChecked: boolean; understandable: boolean } | null,
  ) =>
    request<{ passed: boolean; feedback: string; attempt: import("./types").ExerciseAttempt; results?: boolean[] | null }>(`/api/learning/syllabus/${id}/exercise`, {
      method: "POST",
      body: JSON.stringify({ answer, mistakeCategory, rubricAssessment }),
    }),
  syllabusMistakes: () => request<{ mistakes: SyllabusMistakeSummary[] }>("/api/learning/syllabus/mistakes"),
  learningPace: () => request<RoutePace>("/api/learning/pace"),
  toggleSyllabusItem: (id: string, completed: boolean) =>
    request<{ item: SyllabusItem }>(`/api/learning/syllabus/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ completed }),
    }),
  updateSyllabusNotebook: (
    id: string,
    data: Partial<{ examples: string | null; exceptions: string | null; commonMistakes: string | null }>,
  ) =>
    request<{ item: SyllabusItem }>(`/api/learning/syllabus/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  setStationSkipped: (level: CefrLevel, theme: string, skipped: boolean) =>
    request<{ updated: number }>("/api/learning/syllabus/station", {
      method: "PATCH",
      body: JSON.stringify({ level, theme, skipped }),
    }),
  addSyllabusItem: (data: {
    level: CefrLevel;
    category: SyllabusCategory;
    theme: string;
    title: string;
    description?: string | null;
    afterTheme?: string | null;
  }) => request<{ item: SyllabusItem }>("/api/learning/syllabus/item", { method: "POST", body: JSON.stringify(data) }),
  deleteSyllabusItem: (id: string) => request<void>(`/api/learning/syllabus/${id}`, { method: "DELETE" }),

  /** aiMatch: Claude matching is set up on the server; aiMatchIssue: why it isn't working right now (e.g. no credit). */
  learningSources: () => request<{ sources: StudySource[]; aiMatch: boolean; aiMatchIssue: string | null }>("/api/learning/sources"),
  addStudySource: (data: {
    type: StudySourceType;
    title: string;
    url?: string | null;
    provider?: string | null;
    level?: CefrLevel | null;
    totalUnits?: number | null;
    completedUnits?: number;
    unitLabel?: StudySourceUnitLabel;
    notes?: string | null;
    autoFetch?: boolean;
    /** A station chosen by hand; null/omitted = automatic (Claude picks, then the lessons' topics decide). */
    stationKey?: string | null;
    /** Books: an ISBN typed in "Link or ISBN" (a book link goes in url). */
    isbn?: string | null;
    /** A pasted table of contents: one unit (chapter) per line. */
    contents?: string | null;
  }) =>
    request<{ source: StudySource; fetch: PlaylistFetchOutcome }>("/api/learning/sources", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  previewStudySource: (data: { type: StudySourceType; title?: string | null; url?: string | null; isbn?: string | null }) =>
    request<SourcePreview>("/api/learning/sources/preview", { method: "POST", body: JSON.stringify(data) }),
  toggleSourceUnit: (sourceId: string, unitId: string, done: boolean) =>
    request<{ source: StudySource }>(`/api/learning/sources/${sourceId}/units/${unitId}`, {
      method: "PATCH",
      body: JSON.stringify({ done }),
    }),
  updateUnitDescription: (sourceId: string, unitId: string, description: string | null) =>
    request<{ source: StudySource }>(`/api/learning/sources/${sourceId}/units/${unitId}`, {
      method: "PATCH",
      body: JSON.stringify({ description }),
    }),
  updateUnitNotes: (sourceId: string, unitId: string, notes: string | null) =>
    request<{ source: StudySource }>(`/api/learning/sources/${sourceId}/units/${unitId}`, {
      method: "PATCH",
      body: JSON.stringify({ notes }),
    }),
  updateUnitTitle: (sourceId: string, unitId: string, title: string) =>
    request<{ source: StudySource }>(`/api/learning/sources/${sourceId}/units/${unitId}`, {
      method: "PATCH",
      body: JSON.stringify({ title }),
    }),
  addSourceUnit: (sourceId: string, data: { title: string; notes?: string | null }) =>
    request<{ source: StudySource }>(`/api/learning/sources/${sourceId}/units`, { method: "POST", body: JSON.stringify(data) }),
  /** Saves the note and asks Claude which syllabus topics it covers; returns suggestions to review. */
  matchUnitTopics: (sourceId: string, unitId: string, notes: string | null) =>
    request<{ source: StudySource; found: number; linked: number }>(`/api/learning/sources/${sourceId}/units/${unitId}/match`, {
      method: "POST",
      body: JSON.stringify({ notes }),
    }),
  updateUnitTopics: (sourceId: string, unitId: string, change: Partial<{ confirm: string[]; reject: string[]; add: string[]; remove: string[] }>) =>
    request<{ source: StudySource }>(`/api/learning/sources/${sourceId}/units/${unitId}/topics`, {
      method: "PATCH",
      body: JSON.stringify(change),
    }),
  updateStudySource: (
    id: string,
    data: Partial<{
      type: StudySourceType;
      title: string;
      url: string | null;
      provider: string | null;
      level: CefrLevel | null;
      totalUnits: number | null;
      completedUnits: number;
      unitLabel: StudySourceUnitLabel;
      notes: string | null;
      // set via the two-step flow: upload (kind: "source_cover") then PATCH
      // with the new file's id; null clears the cover
      coverFileId: string | null;
      // choosing a station pins it; stationAuto hands it back to the lessons' topics
      stationKey: string | null;
      stationAuto: true;
      // re-fetch the default cover from the link (YouTube thumbnail / og:image)
      refetchCover: boolean;
      // a pasted table of contents replaces the unit titles (one per line)
      contents: string;
      // look the source up again and fill only what's still empty (provider, cover, unit count)
      refetchDetails: boolean;
      isbn: string | null;
      // a counter-only source becomes a list of units (ticks kept), so each can hold what you studied
      listUnits: true;
      // Today's ticket takes the next lesson every study day
      dailyLesson: boolean;
      // minutes a lesson is budgeted at; null = the type's default
      minutesPerUnit: number | null;
    }>,
  ) =>
    request<{ source: StudySource; fetch?: PlaylistFetchOutcome }>(`/api/learning/sources/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  logSourceProgress: (id: string, delta = 1) =>
    request<{ source: StudySource }>(`/api/learning/sources/${id}/progress`, {
      method: "POST",
      body: JSON.stringify({ delta }),
    }),
  deleteStudySource: (id: string) =>
    request<void>(`/api/learning/sources/${id}`, { method: "DELETE" }),
  sourcesActivity: (opts: { cursor?: string } = {}) =>
    request<ActivityFeedResponse>(
      `/api/learning/sources/activity${opts.cursor ? `?${new URLSearchParams({ cursor: opts.cursor })}` : ""}`,
    ),

  /** checkpointIndex (1–3): a mixed test scoped to that checkpoint's stations at `level`. */
  startSelfTest: (opts: { size?: number; checkpointIndex?: number; level?: CefrLevel } = {}) =>
    request<{ questions: SessionQuestion[]; level: CefrLevel; checkpoint?: { index: number; stations: string[]; scopedQuestions: number } }>("/api/learning/quiz", {
      method: "POST",
      body: JSON.stringify(opts),
    }),
  quizResults: () => request<QuizResultsResponse>("/api/learning/quiz/results"),
  genderDrill: (opts: { size?: number; wordId?: string; shakyOnly?: boolean } = {}) =>
    request<{ words: { wordId: string; headword: string; meaning: string | null; article: "der" | "die" | "das" }[] }>("/api/learning/quiz/gender-drill", {
      method: "POST",
      body: JSON.stringify(opts),
    }),
  listenType: (size = 8) =>
    request<{ words: { wordId: string; headword: string; meaning: string | null; audioUrl: string }[] }>("/api/learning/quiz/listen-type", {
      method: "POST",
      body: JSON.stringify({ size }),
    }),

  examStatus: () => request<ExamStatus>("/api/learning/exam/status"),
  /** mode "mock": practice run with no 7-day lock that never counts as a pass. */
  /** A listening question's clip for an attempt (auth'd fetch; play it as a blob). */
  examAudioUrl: (attemptId: string, qid: string) => `/api/learning/exam/${attemptId}/audio/${encodeURIComponent(qid)}`,
  examTranscript: (attemptId: string, qid: string) =>
    request<{ transcript: string }>(`/api/learning/exam/${attemptId}/transcript/${encodeURIComponent(qid)}`),
  startExam: (mode: "real" | "mock" = "real") =>
    request<{ attemptId: string; level: CefrLevel; mode: "real" | "mock"; questions: ExamQuestionPublic[]; timeLimitMinutes: number }>(
      "/api/learning/exam/start",
      { method: "POST", body: JSON.stringify({ mode }) },
    ),
  submitExam: (attemptId: string, answers: { qid: string; answer: string | number | boolean }[]) =>
    request<{ attempt: ExamAttempt; wouldHavePassed: boolean }>(`/api/learning/exam/${attemptId}/submit`, {
      method: "POST",
      body: JSON.stringify({ answers }),
    }),
  submitQuizResult: (data: {
    score: number;
    total: number;
    kind: "mixed" | "checkpoint" | "gender_drill" | "listen_type";
    level?: CefrLevel | null;
    checkpointIndex?: number | null;
    questionIds?: string[];
    breakdown?: TopicBreakdown[];
    typeBreakdown?: { type: "mcq" | "fill_blank" | "true_false"; correct: number; total: number }[];
    answers?: { wordId: string; article: "der" | "die" | "das"; picked: "der" | "die" | "das" }[];
  }) =>
    request<{ result: SelfTestResult; flaggedShaky?: number }>("/api/learning/quiz/results", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  addToNotebook: (data: {
    level: CefrLevel;
    topic: string;
    questionPrompt: string;
    explanation?: string | null;
    theme?: string | null;
  }) => request<NotebookLinkResult>("/api/learning/quiz/notebook", { method: "POST", body: JSON.stringify(data) }),

  roadmapStatus: () => request<RoadmapStatus>("/api/learning/roadmap/status"),
  updateStudyCapacity: (data: CapacityUpdate) =>
    request<Omit<RoadmapStatus, "activated" | "startedAt">>("/api/learning/roadmap/capacity", {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  dailyJournal: (date: string) => request<{ journal: DailyJournal | null }>(`/api/learning/roadmap/journal/day/${date}`),
  saveDailyJournal: (date: string, data: Pick<DailyJournal, "learned" | "difficult" | "nextStep">) =>
    request<{ journal: DailyJournal }>(`/api/learning/roadmap/journal/day/${date}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),
  activateRoadmap: (startDate?: string) =>
    request<{ startedAt: string }>("/api/learning/roadmap/activate", {
      method: "POST",
      body: JSON.stringify(startDate ? { startDate } : {}),
    }),
  /** Rebuilds the route from today and restarts the streak; unticked keeps clear that data. */
  resetRoadmap: (keep: { keepWords?: boolean; keepNotes?: boolean; keepApplications?: boolean } = {}) =>
    request<{ startedAt: string; cleared: { words: number; notes: number; applications: number } }>("/api/learning/roadmap/reset", {
      method: "POST",
      body: JSON.stringify(keep),
    }),
  roadmapToday: () => request<RoadmapTodayResponse>("/api/learning/roadmap/today"),
  /** "Take another": the given open topic, or the next one in queue order. */
  takeTopic: (syllabusItemId?: string) =>
    request<{ task: RoadmapTask }>("/api/learning/roadmap/take", { method: "POST", body: JSON.stringify(syllabusItemId ? { syllabusItemId } : {}) }),
  roadmapExtras: () => request<{ extras: RoadmapExtra[] }>("/api/learning/roadmap/extras"),
  roadmapTask: (id: string) => request<{ task: RoadmapTask }>(`/api/learning/roadmap/tasks/${id}`),
  roadmapWeek: () => request<RoadmapWeekResponse>("/api/learning/roadmap/week"),
  updateRoadmapTask: (
    id: string,
    data: Partial<{
      completed: boolean;
      dropped: boolean;
      journalEntry: string | null;
      minutesSpent: number | null;
      dayOffset: number;
      timerAction: "start" | "pause" | "reset";
      setSeconds: number;
    }>,
  ) =>
    request<{ task: RoadmapTask }>(`/api/learning/roadmap/tasks/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  toggleRoadmapTask: (id: string, completed: boolean) =>
    request<{ task: RoadmapTask }>(`/api/learning/roadmap/tasks/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ completed }),
    }),
  rescheduleRoadmapTask: (id: string, dayOffset: number) =>
    request<{ task: RoadmapTask }>(`/api/learning/roadmap/tasks/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ dayOffset }),
    }),
  addRoadmapTask: (data: { date: string; title: string; description?: string | null; skill?: RoadmapSkill | null }) =>
    request<{ task: RoadmapTask }>("/api/learning/roadmap/tasks", { method: "POST", body: JSON.stringify(data) }),
  roadmapJournal: (skill: RoadmapSkill) =>
    request<{ tasks: RoadmapJournalTask[] }>(`/api/learning/roadmap/journal/${skill}`),

  notesFeed: (q?: string) => request<NotesFeedResponse>(`/api/notes${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  taskNotes: (roadmapTaskId: string) => request<{ notes: Note[] }>(`/api/notes?roadmapTaskId=${roadmapTaskId}`),
  wordNotes: (wordId: string) => request<{ notes: Note[] }>(`/api/notes?wordId=${wordId}`),
  syllabusItemNotes: (syllabusItemId: string) => request<{ notes: Note[] }>(`/api/notes?syllabusItemId=${syllabusItemId}`),
  syllabusStationNotes: (level: CefrLevel, theme: string) =>
    request<{ notes: Note[] }>(`/api/learning/syllabus/stations/${level}/${encodeURIComponent(theme)}/notes`),
  createNote: (data: {
    title?: string | null;
    body?: string | null;
    skill?: RoadmapSkill | null;
    syllabusItemId?: string | null;
    roadmapTaskId?: string | null;
    wordId?: string | null;
    contextTag?: string | null;
    category?: NoteCategory;
    pinned?: boolean;
    applicationId?: string | null;
    stationKey?: string | null;
    studySourceId?: string | null;
  }) => request<{ note: Note }>("/api/notes", { method: "POST", body: JSON.stringify(data) }),
  notesWall: () => request<{ notes: WallNote[] }>("/api/notes/wall"),
  surfacedNotes: () => request<{ notes: Note[] }>("/api/notes/surfaced"),
  resurfaceNote: (id: string, outcome: "again" | "known") =>
    request<{ note: Note }>(`/api/notes/${id}/resurface`, { method: "POST", body: JSON.stringify({ outcome }) }),
  stationNotes: (stationKey: string) =>
    request<{ notes: Note[] }>(`/api/notes?stationKey=${encodeURIComponent(stationKey)}`),
  updateNote: (
    id: string,
    data: Partial<{
      title: string | null;
      body: string | null;
      skill: RoadmapSkill | null;
      syllabusItemId: string | null;
      roadmapTaskId: string | null;
      wordId: string | null;
      contextTag: string | null;
      category: NoteCategory;
      pinned: boolean;
      applicationId: string | null;
      stationKey: string | null;
      studySourceId: string | null;
    }>,
  ) => request<{ note: Note }>(`/api/notes/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteNote: (id: string) => request<void>(`/api/notes/${id}`, { method: "DELETE" }),
  roadmapWeeklyReview: (date?: string) =>
    request<RoadmapWeeklyReview>(`/api/learning/roadmap/review/week${date ? `?date=${date}` : ""}`),
  roadmapMonthlyReview: (month: string) =>
    request<RoadmapMonthlyReview>(`/api/learning/roadmap/review/month?month=${month}`),
  goetheReadiness: () => request<GoetheReadiness>("/api/learning/roadmap/readiness"),
  setExamTarget: (examTargetDate: string | null) =>
    request<{ examTargetDate: string | null }>("/api/learning/roadmap/exam-target", {
      method: "PATCH",
      body: JSON.stringify({ examTargetDate }),
    }),
  learningProgress: (period: ProgressPeriod = "30d") =>
    request<ProgressResponse>(`/api/learning/roadmap/progress?period=${period}`),

  portals: () => request<{ portals: Portal[] }>("/api/portals"),
  addPortal: (data: { label: string; url: string }) =>
    request<{ portal: Portal }>("/api/portals", { method: "POST", body: JSON.stringify(data) }),
  markPortalChecked: (id: string) =>
    request<{ portal: Portal }>(`/api/portals/${id}/checked`, { method: "POST" }),
  deletePortal: (id: string) => request<void>(`/api/portals/${id}`, { method: "DELETE" }),

  activityPing: (learning: boolean) =>
    request<void>("/api/activity/ping", { method: "POST", body: JSON.stringify({ learning }) }),
  activitySummary: (days?: number) =>
    request<ActivitySummary>(`/api/activity/summary${days ? `?days=${days}` : ""}`),
};

/**
 * Uploads a file as multipart form data. Separate from request() because the
 * shared wrapper hardcodes a JSON content type — here the browser must set
 * the multipart boundary itself.
 */
export async function uploadFile(
  file: File,
  opts: {
    kind: "document" | "cv_photo" | "audio_recording" | "source_cover";
    syllabusItemId?: string;
    studySourceId?: string;
    roadmapTaskId?: string;
    noteId?: string;
  },
): Promise<UploadedFileMeta> {
  const token = getToken();
  const form = new FormData();
  form.append("file", file);
  form.append("kind", opts.kind);
  if (opts.syllabusItemId) form.append("syllabusItemId", opts.syllabusItemId);
  if (opts.studySourceId) form.append("studySourceId", opts.studySourceId);
  if (opts.roadmapTaskId) form.append("roadmapTaskId", opts.roadmapTaskId);
  if (opts.noteId) form.append("noteId", opts.noteId);
  const res = await fetch("/api/files", {
    method: "POST",
    headers: { "X-Client-Id": CLIENT_ID, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: form,
  });
  if (res.status === 401 && getToken()) {
    clearSession();
    window.location.href = "/login";
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(res.status, body.error ?? `Upload failed (${res.status})`);
  }
  return ((await res.json()) as { file: UploadedFileMeta }).file;
}

/** Fetches a stored file with auth and returns an object URL (caller revokes). */
export async function fetchFileBlobUrl(fileId: string): Promise<string> {
  const token = getToken();
  const res = await fetch(`/api/files/${fileId}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new ApiError(res.status, "File not available");
  return URL.createObjectURL(await res.blob());
}

/** Downloads a stored file via a temporary anchor element. */
export async function downloadFile(fileId: string, name: string): Promise<void> {
  const url = await fetchFileBlobUrl(fileId);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Plays a word's recording; words without one fall back to the server's cached Edge TTS of the headword. Call from
 * the click handler itself (see playAuthedAudio). */
export function playWordAudio(wordId: string): Promise<void> {
  return playAuthedAudio(`/api/words/${wordId}/audio?fallback=tts`);
}

export function preloadWordAudio(wordId: string): void {
  preloadAuthedAudio(`/api/words/${wordId}/audio?fallback=tts`);
}
