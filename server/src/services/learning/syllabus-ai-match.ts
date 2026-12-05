import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

/**
 * Matches a source lesson (its title, description and the user's "What I studied" note) to their CEFR syllabus topics
 * with Claude, and picks the station a new source fuels from its title and chapter list. auto-match.ts runs the lesson
 * match by itself when a lesson is done: matches at AUTO_APPLY_CONFIDENCE or above are linked straight away (and can be
 * removed with one tap), the rest wait as suggestions for the user to confirm.
 *
 * Off without ANTHROPIC_API_KEY: nothing is matched and the manual topic picker still works.
 */

export const AI_MATCH_MODEL = "claude-haiku-5-5";
/** Below this Claude is guessing; not worth a suggestion the user has to reject. */
export const MIN_CONFIDENCE = 0.4;
export const MAX_MATCHES = 8;
/** At or above this a match is linked without asking ("names the topic outright" in the prompt's scale). */
export const AUTO_APPLY_CONFIDENCE = 0.8;

export function aiMatchAvailable(): boolean {
  return !!process.env.ANTHROPIC_API_KEY?.trim();
}

export interface MatchCandidate {
  id: string;
  level: string;
  category: string;
  theme: string | null;
  title: string;
}

export interface MatchLesson {
  sourceTitle: string;
  title: string;
  description: string | null;
  notes: string | null;
}

export interface TopicSuggestion {
  id: string;
  confidence: number;
  reason: string;
}

const LEVELS = ["a1", "a2", "b1"];

/** Topics worth offering: the source's level and its neighbours (all levels when the source has none). */
export function candidatesFor<T extends { level: string }>(topics: T[], level: string | null): T[] {
  const i = level ? LEVELS.indexOf(level) : -1;
  if (i === -1) return topics;
  return topics.filter((t) => Math.abs(LEVELS.indexOf(t.level) - i) <= 1);
}

const INSTRUCTIONS = `You match a German learner's study notes to topics in their CEFR syllabus.

The learner is working through a source (a book, course, video series or podcast) and has written, for one chapter or video, its title and what they studied in it. Pick the syllabus topics that this chapter actually teaches or practises, judging from the title, the description and the notes. Notes may be in German, English or a mix, and may use German grammar terms (Dativ, Perfekt, Modalverben, Nebensätze mit weil) or vocabulary themes (Körperteile, Wohnen, beim Arzt).

Rules:
- Only pick a topic when the notes clearly cover it. A wrong match would mark work as done that the learner hasn't done, so leave out anything uncertain. An empty list is a fine answer.
- Use only ids from the list below, exactly as written.
- At most ${MAX_MATCHES} topics, most certain first.
- confidence: 0.9+ when the notes name the topic outright, around 0.6 when it's clearly implied, lower when unsure.
- reason: under 15 words, saying which words in the notes point to the topic.

Syllabus topics, one per line as id|level|category|theme|title:`;

/** The system prompt: instructions plus the candidate list. Stable for a user and level, so it caches across lessons. */
export function buildSystemPrompt(candidates: MatchCandidate[]): string {
  const lines = candidates.map((c) => [c.id, c.level, c.category, c.theme ?? "", c.title].map((v) => v.replace(/[|\n]/g, " ")).join("|"));
  return `${INSTRUCTIONS}\n${lines.join("\n")}`;
}

export function buildUserMessage(lesson: MatchLesson): string {
  return [
    `Source: ${lesson.sourceTitle}`,
    `Chapter / video: ${lesson.title}`,
    lesson.description?.trim() ? `Description: ${lesson.description.trim()}` : null,
    lesson.notes?.trim() ? `What I studied: ${lesson.notes.trim()}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

export const MATCH_SCHEMA = {
  type: "object",
  properties: {
    matches: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          confidence: { type: "number" },
          reason: { type: "string" },
        },
        required: ["id", "confidence", "reason"],
        additionalProperties: false,
      },
    },
  },
  required: ["matches"],
  additionalProperties: false,
} as const;

const responseSchema = z.object({
  matches: z.array(z.object({ id: z.string(), confidence: z.number(), reason: z.string() })),
});

/**
 * Claude's JSON → suggestions: drops ids that aren't candidates (and repeats), clamps confidence to 0..1, drops the
 * unsure ones, keeps the most certain MAX_MATCHES. Malformed output means no suggestions, never an error.
 */
export function parseMatchResponse(text: string, candidateIds: Set<string>): TopicSuggestion[] {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return [];
  }
  const parsed = responseSchema.safeParse(json);
  if (!parsed.success) return [];
  const seen = new Set<string>();
  const out: TopicSuggestion[] = [];
  for (const m of parsed.data.matches) {
    if (!candidateIds.has(m.id) || seen.has(m.id)) continue;
    seen.add(m.id);
    const confidence = Math.min(1, Math.max(0, Number.isFinite(m.confidence) ? m.confidence : 0));
    if (confidence < MIN_CONFIDENCE) continue;
    out.push({ id: m.id, confidence, reason: m.reason.trim().slice(0, 160) });
  }
  return out.sort((a, b) => b.confidence - a.confidence).slice(0, MAX_MATCHES);
}

export class AiMatchError extends Error {
  constructor(
    message: string,
    readonly status: 429 | 502 | 503,
  ) {
    super(message);
  }
}

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ timeout: 30_000, maxRetries: 1 }));

export const OUT_OF_CREDIT = "Claude matching is paused: the server's Anthropic account is out of credit";
export const KEY_REJECTED = "Claude matching is paused: the server's Anthropic API key was rejected";

/** What an API failure means for the user, in words they can act on (and the status the route answers). */
export function describeApiError(status: number | undefined, message: string): AiMatchError {
  if (status === 429) return new AiMatchError("Claude is busy — try again in a minute", 429);
  if (/credit balance/i.test(message)) return new AiMatchError(OUT_OF_CREDIT, 503);
  if (status === 401 || status === 403) return new AiMatchError(KEY_REJECTED, 503);
  return new AiMatchError("Couldn't reach Claude — try again later", 502);
}

// the last call's lasting problem (no credit, a bad key), so the Library can say why nothing gets matched; a
// passing one (busy, a network blip) isn't worth a banner. Cleared by the next call that works.
let issue: string | null = null;
export const aiMatchIssue = () => issue;

async function callClaude(system: string, user: string, schema: { [key: string]: unknown }, maxTokens: number): Promise<string | null> {
  let response: Anthropic.Message;
  try {
    response = await getClient().messages.create({
      model: AI_MATCH_MODEL,
      max_tokens: maxTokens,
      output_config: { effort: "low", format: { type: "json_schema", schema } },
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: user }],
    });
  } catch (e) {
    if (e instanceof Anthropic.APIError) {
      console.error("[syllabus-ai-match] API error:", e.status, e.message);
      const err = describeApiError(e.status, e.message);
      if (err.status === 503) issue = err.message;
      throw err;
    }
    throw e;
  }
  issue = null;
  if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") return null;
  return response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
}

/** One call to Claude. Throws AiMatchError (with the HTTP status the route should answer) when it can't help. */
export async function runAiMatch(lesson: MatchLesson, candidates: MatchCandidate[]): Promise<TopicSuggestion[]> {
  if (!aiMatchAvailable()) throw new AiMatchError("Syllabus matching isn't set up on this server", 503);
  if (candidates.length === 0) return [];
  const text = await callClaude(buildSystemPrompt(candidates), buildUserMessage(lesson), MATCH_SCHEMA, 4096);
  return text === null ? [] : parseMatchResponse(text, new Set(candidates.map((c) => c.id)));
}

// ── a new source's station ──

export interface StationCandidate {
  key: string;
  level: string;
  index: number;
  theme: string;
  /** A few of its topic titles, so a theme name like "Alltag" says what it holds. */
  topics: string[];
}

export interface StationSource {
  title: string;
  type: string;
  provider: string | null;
  level: string | null;
  notes: string | null;
  unitTitles: string[];
}

/** Below this the station pick is a guess: the source stays without one until its lessons have topics. */
export const MIN_STATION_CONFIDENCE = 0.5;

const STATION_INSTRUCTIONS = `You place a German learner's study source on their CEFR syllabus journey.

The journey is a list of stations, each a theme with its syllabus topics. Given a source (a book, course, video series or podcast) with its title, author, level, the learner's introduction and its chapter or video titles, pick the one station whose topics it teaches most. A source that covers a whole level (a general textbook or course) belongs to the station its first chapters teach.

Rules:
- Use only a key from the list below, exactly as written, or "" when nothing fits clearly.
- confidence: 0.9+ when the titles name the station's theme or topics outright, around 0.6 when it's clearly implied, lower when unsure.

Stations, one per line as key|level|number|theme|some of its topics:`;

export function buildStationPrompt(stations: StationCandidate[]): string {
  const lines = stations.map((s) => [s.key, s.level, String(s.index), s.theme, s.topics.join("; ")].map((v) => v.replace(/[|\n]/g, " ")).join("|"));
  return `${STATION_INSTRUCTIONS}\n${lines.join("\n")}`;
}

export function buildStationMessage(source: StationSource): string {
  const units = source.unitTitles.slice(0, 40);
  return [
    `Source: ${source.title} (${source.type})`,
    source.provider ? `By: ${source.provider}` : null,
    source.level ? `Level: ${source.level.toUpperCase()}` : null,
    source.notes?.trim() ? `Introduction: ${source.notes.trim()}` : null,
    units.length ? `Chapters / videos:\n${units.map((t, i) => `${i + 1}. ${t}`).join("\n")}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

export const STATION_SCHEMA = {
  type: "object",
  properties: { key: { type: "string" }, confidence: { type: "number" } },
  required: ["key", "confidence"],
  additionalProperties: false,
} as const;

/** Claude's JSON → a station key from the list, or null (unknown key, unsure, malformed). */
export function parseStationResponse(text: string, keys: Set<string>): string | null {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  const parsed = z.object({ key: z.string(), confidence: z.number() }).safeParse(json);
  if (!parsed.success || !keys.has(parsed.data.key) || !(parsed.data.confidence >= MIN_STATION_CONFIDENCE)) return null;
  return parsed.data.key;
}

/** The station a source fuels, by Claude, or null when nothing fits. Throws AiMatchError like runAiMatch. */
export async function runStationPick(source: StationSource, stations: StationCandidate[]): Promise<string | null> {
  if (!aiMatchAvailable()) throw new AiMatchError("Syllabus matching isn't set up on this server", 503);
  if (stations.length === 0) return null;
  const text = await callClaude(buildStationPrompt(stations), buildStationMessage(source), STATION_SCHEMA, 1024);
  return text === null ? null : parseStationResponse(text, new Set(stations.map((s) => s.key)));
}

// ── per-user rate limit (in memory: one server process) ──

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
export const LIMITS = { perHour: 20, perDay: 100 };
const calls = new Map<string, number[]>();

/** Records a match call for the user if they're under the limits; false = over them. */
export function takeMatchQuota(userId: string, now = Date.now()): boolean {
  const recent = (calls.get(userId) ?? []).filter((t) => now - t < DAY);
  if (recent.length >= LIMITS.perDay || recent.filter((t) => now - t < HOUR).length >= LIMITS.perHour) {
    calls.set(userId, recent);
    return false;
  }
  recent.push(now);
  calls.set(userId, recent);
  return true;
}
