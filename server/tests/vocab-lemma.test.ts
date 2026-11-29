import { describe, expect, it } from "vitest";
import { lemmaAction } from "../src/services/vocab/lemma.js";

const antworten = { headword: "antworten", pos: "verb", meaning: "to answer" };
const antwortForm = { form: "Antworten", tags: "plural", lemma: "Antwort", lemmaPos: "noun" };

describe("lemmaAction", () => {
  it("keeps a dictionary word", () => {
    expect(lemmaAction("antworten", "(Verb) to answer", [antworten], [])).toEqual({ kind: "keep" });
    expect(lemmaAction("Antwort", "(Noun) answer", [{ headword: "Antwort", pos: "noun", meaning: "answer" }], [])).toEqual({ kind: "keep" });
  });

  it("folds a noun plural into its singular", () => {
    expect(lemmaAction("Antworten", "(Noun) answers", [antworten], [antwortForm])).toEqual({
      kind: "merge",
      lemma: "Antwort",
      formNote: "Antworten = plural of Antwort",
    });
    // real card, 2026-11-29: untagged parts but a tagged meaning that is itself a form-of gloss
    const zahlen = { form: "Zahlen", tags: "plural", lemma: "Zahl", lemmaPos: "noun" };
    expect(lemmaAction("Zahlen", "(Noun) gerund of zahlen; (Noun) plural of Zahl", [], [zahlen]).kind).toBe("merge");
  });

  it("recases a verb written with a capital", () => {
    expect(lemmaAction("Antworten", "(Verb) to answer", [antworten], [antwortForm])).toEqual({ kind: "recase", front: "antworten" });
  });

  it("folds a conjugated verb into its infinitive", () => {
    const bist = { headword: "bist", pos: "verb", meaning: null };
    expect(lemmaAction("bist", "(Verb) to be", [bist], [{ form: "bist", tags: "second-person singular present", lemma: "sein", lemmaPos: "verb" }])).toEqual({
      kind: "merge",
      lemma: "sein",
      formNote: "bist = second-person singular present of sein",
    });
  });

  it("keeps a word that only looks like a form (real misses from the 2026-11-29 dry run)", () => {
    const danken = { form: "danke", tags: "first-person, indicative, present, singular", lemma: "danken", lemmaPos: "verb" };
    expect(lemmaAction("danke", "(Interjection) thanks, thank you", [], [danken])).toEqual({ kind: "keep" });
    expect(lemmaAction("danke", "thanks, thank you", [], [danken])).toEqual({ kind: "keep" });
    const lehrerin = { form: "Lehrer", tags: "masculine", lemma: "Lehrerin", lemmaPos: "noun" };
    expect(lemmaAction("Lehrer", "(Noun) teacher", [], [lehrerin])).toEqual({ kind: "keep" });
    const schweiz = { form: "die Schweiz", tags: "definite nominative", lemma: "Schweiz", lemmaPos: "name" };
    expect(lemmaAction("die Schweiz", "Switzerland", [], [schweiz])).toEqual({ kind: "keep" });
  });

  it("leaves a word the dictionary doesn't know", () => {
    expect(lemmaAction("Radiomoderatorin", "(Noun) radio presenter", [], [])).toEqual({ kind: "keep" });
  });
});

describe("lemmaAction on an adjective form", () => {
  it("follows a form whose own entry has only a grammar label (passed as null)", () => {
    const entries = [{ headword: "wichtige", pos: "adj", meaning: null }];
    const forms = [{ form: "wichtige", tags: "feminine, nominative, singular, strong, without-article", lemma: "wichtig", lemmaPos: "adj" }];
    expect(lemmaAction("wichtige", "(Adjective) strong/mixed nominative/accusative feminine singular", entries, forms)).toMatchObject({
      kind: "merge", lemma: "wichtig",
    });
  });
  it("picks the form of the card's own word class", () => {
    const forms = [
      { form: "verwandte", tags: "past", lemma: "verwenden", lemmaPos: "verb" },
      { form: "verwandte", tags: "feminine, nominative, singular, strong, without-article", lemma: "verwandt", lemmaPos: "adj" },
    ];
    expect(lemmaAction("verwandte", "(Adjective) strong/mixed nominative/accusative feminine singular", [], forms)).toMatchObject({ lemma: "verwandt" });
  });
});
