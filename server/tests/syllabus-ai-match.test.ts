import { describe, expect, it } from "vitest";
import {
  KEY_REJECTED,
  LIMITS,
  MAX_MATCHES,
  OUT_OF_CREDIT,
  buildStationMessage,
  buildStationPrompt,
  buildSystemPrompt,
  buildUserMessage,
  candidatesFor,
  describeApiError,
  parseMatchResponse,
  parseStationResponse,
  takeMatchQuota,
} from "../src/services/learning/syllabus-ai-match.js";

const ids = new Set(["t1", "t2", "t3"]);
const json = (matches: unknown) => JSON.stringify({ matches });

describe("parseMatchResponse", () => {
  it("keeps known ids, most certain first", () => {
    const out = parseMatchResponse(json([{ id: "t2", confidence: 0.6, reason: "Dativ" }, { id: "t1", confidence: 0.95, reason: "names it " }]), ids);
    expect(out).toEqual([
      { id: "t1", confidence: 0.95, reason: "names it" },
      { id: "t2", confidence: 0.6, reason: "Dativ" },
    ]);
  });

  it("drops unknown ids, repeats and unsure matches, and clamps confidence", () => {
    const out = parseMatchResponse(
      json([
        { id: "nope", confidence: 0.9, reason: "" },
        { id: "t1", confidence: 1.7, reason: "a" },
        { id: "t1", confidence: 0.5, reason: "again" },
        { id: "t3", confidence: 0.2, reason: "guess" },
      ]),
      ids,
    );
    expect(out).toEqual([{ id: "t1", confidence: 1, reason: "a" }]);
  });

  it("returns nothing for malformed output", () => {
    expect(parseMatchResponse("not json", ids)).toEqual([]);
    expect(parseMatchResponse(JSON.stringify({ topics: [] }), ids)).toEqual([]);
    expect(parseMatchResponse(json([{ id: "t1" }]), ids)).toEqual([]);
  });

  it(`keeps at most ${MAX_MATCHES}`, () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ id: `x${i}`, confidence: 0.5 + i / 100, reason: "" }));
    const out = parseMatchResponse(json(many), new Set(many.map((m) => m.id)));
    expect(out).toHaveLength(MAX_MATCHES);
    expect(out[0]!.id).toBe("x11");
  });
});

describe("candidatesFor", () => {
  const topics = [{ level: "a1" }, { level: "a2" }, { level: "b1" }];
  it("offers the source's level and its neighbours", () => {
    expect(candidatesFor(topics, "a1").map((t) => t.level)).toEqual(["a1", "a2"]);
    expect(candidatesFor(topics, "a2").map((t) => t.level)).toEqual(["a1", "a2", "b1"]);
  });
  it("offers everything when the source has no level", () => {
    expect(candidatesFor(topics, null)).toHaveLength(3);
  });
});

describe("prompts", () => {
  const c = [{ id: "t1", level: "a1", category: "grammar", theme: "Cases", title: "Dative | prepositions" }];
  it("lists candidates one per line and is stable for the same input (so it caches)", () => {
    const p = buildSystemPrompt(c);
    expect(p).toContain("t1|a1|grammar|Cases|Dative   prepositions");
    expect(buildSystemPrompt(c)).toBe(p);
  });
  it("leaves out empty fields from the lesson message", () => {
    expect(buildUserMessage({ sourceTitle: "Menschen A1", title: "Kapitel 7", description: null, notes: " Dativ " })).toBe(
      "Source: Menschen A1\nChapter / video: Kapitel 7\nWhat I studied: Dativ",
    );
  });
});

describe("takeMatchQuota", () => {
  it("allows the hourly limit, then refuses until the hour has passed", () => {
    const t0 = 1_000_000_000_000;
    for (let i = 0; i < LIMITS.perHour; i++) expect(takeMatchQuota("u1", t0 + i)).toBe(true);
    expect(takeMatchQuota("u1", t0 + 100)).toBe(false);
    expect(takeMatchQuota("u2", t0 + 100)).toBe(true);
    expect(takeMatchQuota("u1", t0 + 3_600_001)).toBe(true);
  });
});

describe("describeApiError", () => {
  it("says the account is out of credit instead of 'couldn't reach'", () => {
    const e = describeApiError(400, 'Your credit balance is too low to access the Anthropic API.');
    expect([e.status, e.message]).toEqual([503, OUT_OF_CREDIT]);
  });

  it("tells a rejected key and a busy API apart from a network failure", () => {
    expect(describeApiError(401, "invalid x-api-key").message).toBe(KEY_REJECTED);
    expect(describeApiError(429, "rate limited").status).toBe(429);
    expect(describeApiError(500, "overloaded").status).toBe(502);
  });
});

describe("station pick", () => {
  const keys = new Set(["a1:Wohnen", "a1:Essen"]);
  it("accepts a listed key it's sure enough about", () => {
    expect(parseStationResponse(JSON.stringify({ key: "a1:Essen", confidence: 0.7 }), keys)).toBe("a1:Essen");
  });

  it("rejects unknown keys, empty answers, guesses and malformed output", () => {
    expect(parseStationResponse(JSON.stringify({ key: "b1:Arbeit", confidence: 0.9 }), keys)).toBeNull();
    expect(parseStationResponse(JSON.stringify({ key: "", confidence: 0.9 }), keys)).toBeNull();
    expect(parseStationResponse(JSON.stringify({ key: "a1:Essen", confidence: 0.3 }), keys)).toBeNull();
    expect(parseStationResponse("not json", keys)).toBeNull();
  });

  it("lists stations one per line and the source's chapters numbered", () => {
    const prompt = buildStationPrompt([{ key: "a1:Essen", level: "a1", index: 4, theme: "Essen", topics: ["Im Café", "Lebensmittel|Mengen"] }]);
    expect(prompt.endsWith("a1:Essen|a1|4|Essen|Im Café; Lebensmittel Mengen")).toBe(true);
    const msg = buildStationMessage({ title: "Menschen A1", type: "book", provider: "Hueber", level: "a1", notes: null, unitTitles: ["Hallo!", "Ich bin Journalist."] });
    expect(msg).toBe("Source: Menschen A1 (book)\nBy: Hueber\nLevel: A1\nChapters / videos:\n1. Hallo!\n2. Ich bin Journalist.");
  });
});
