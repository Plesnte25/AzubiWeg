import { describe, expect, it } from "vitest";
import { lemmaAction } from "../src/services/vocab/lemma.js";

const antworten = { headword: "antworten", pos: "verb", meaning: "to answer" };
const antwortForm = { form: "Antworten", tags: "plural", lemma: "Antwort" };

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
  });

  it("recases a verb written with a capital", () => {
    expect(lemmaAction("Antworten", "(Verb) to answer", [antworten], [antwortForm])).toEqual({ kind: "recase", front: "antworten" });
  });

  it("folds a conjugated verb into its infinitive", () => {
    const bist = { headword: "bist", pos: "verb", meaning: null };
    expect(lemmaAction("bist", "to be", [bist], [{ form: "bist", tags: "second-person singular present", lemma: "sein" }])).toEqual({
      kind: "merge",
      lemma: "sein",
      formNote: "bist = second-person singular present of sein",
    });
  });

  it("leaves a word the dictionary doesn't know", () => {
    expect(lemmaAction("Radiomoderatorin", "(Noun) radio presenter", [], [])).toEqual({ kind: "keep" });
  });
});
