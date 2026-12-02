import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

/**
 * Matches what the user wrote about a source lesson ("Dativ-Präpositionen, Körperteile, Termin vereinbaren") to their
 * CEFR syllabus topics with Claude. Only ever produces *suggestions*: nothing is applied until the user confirms them
 * in the Library (routes/learning.ts PATCH …/topics, services/learning/unit-topics.ts).
 *
 * Off without ANTHROPIC_API_KEY: the Library hides "Match to syllabus" and the manual topic picker still works.
 */

export const AI_MATCH_MODEL = "claude-haiku-5-5";
/** Below this Claude is guessing; not worth a suggestion the user has to reject. */
export const MIN_CONFIDENCE = 0.4;
export const MAX_MATCHES = 8;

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

/** One call to Claude. Throws AiMatchError (with the HTTP status the route should answer) when it can't help. */
export async function runAiMatch(lesson: MatchLesson, candidates: MatchCandidate[]): Promise<TopicSuggestion[]> {
  if (!aiMatchAvailable()) throw new AiMatchError("Syllabus matching isn't set up on this server", 503);
  if (candidates.length === 0) return [];
  let response: Anthropic.Message;
  try {
    response = await getClient().messages.create({
      model: AI_MATCH_MODEL,
      max_tokens: 4096,
      output_config: { effort: "low", format: { type: "json_schema", schema: MATCH_SCHEMA } },
      system: [{ type: "text", text: buildSystemPrompt(candidates), cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: buildUserMessage(lesson) }],
    });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) throw new AiMatchError("Claude is busy — try again in a minute", 429);
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
      console.error("[syllabus-ai-match] API key rejected:", e.message);
      throw new AiMatchError("Syllabus matching isn't set up on this server", 503);
    }
    if (e instanceof Anthropic.APIError) {
      console.error("[syllabus-ai-match] API error:", e.status, e.message);
      throw new AiMatchError("Couldn't reach Claude — try again later", 502);
    }
    throw e;
  }
  if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") return [];
  const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  return parseMatchResponse(text, new Set(candidates.map((c) => c.id)));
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
