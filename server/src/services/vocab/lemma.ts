/**
 * Every card should be a dictionary form: a verb in the infinitive, a noun in the nominative singular (user,
 * 2026-11-29: "Antworten" next to "Antwort"). New words already are (resolveWord follows an inflected form to its
 * lemma); this decides what to do with an older card whose front isn't one, e.g. one written to the vault before the
 * app. Pure, so scripts/backfill-tidy-words.ts can feed it dictionary rows.
 */

export type LemmaAction =
  | { kind: "keep" }
  /** The front is a real word in the wrong case ("Antworten" with a verb meaning is the verb "antworten"). */
  | { kind: "recase"; front: string }
  /** The front is an inflected form of `lemma` ("Antworten" = plural of Antwort): fold it into that card. */
  | { kind: "merge"; lemma: string; formNote: string };

export interface DictEntry {
  headword: string;
  pos: string;
  meaning: string | null;
}

export interface DictForm {
  form: string;
  tags: string | null;
  lemma: string;
}

const POS_TAG: Record<string, string> = { Noun: "noun", Verb: "verb", Adjective: "adj", Adverb: "adv", Interjection: "interjection" };

/** The card meaning's own word class, from its leading "(Verb) …" tag, or null when it has none. */
function cardPos(meaning: string | null): string | null {
  const tag = meaning?.match(/^\(([A-Za-z ]+)\)/)?.[1];
  return tag ? (POS_TAG[tag] ?? null) : null;
}

/**
 * `entries` are the dictionary entries sharing the front's lowercase spelling (any case); `forms` are inflected forms
 * spelled exactly like the front (same case), each with the lemma it belongs to.
 */
export function lemmaAction(front: string, meaning: string | null, entries: DictEntry[], forms: DictForm[]): LemmaAction {
  // already a dictionary word with a real meaning, in this exact case
  if (entries.some((e) => e.headword === front && e.meaning)) return { kind: "keep" };

  // the same word in the other case, matching the card's own word class ("Antworten" = "(Verb) to answer")
  const pos = cardPos(meaning);
  const recased = entries.find((e) => e.headword !== front && e.meaning && e.headword.toLowerCase() === front.toLowerCase() && pos === e.pos);
  if (recased) return { kind: "recase", front: recased.headword };

  const form = forms.find((f) => f.form === front && f.lemma !== front);
  if (form) {
    const desc = form.tags ? `${form.tags} of ${form.lemma}` : `form of ${form.lemma}`;
    return { kind: "merge", lemma: form.lemma, formNote: `${front} = ${desc}` };
  }
  return { kind: "keep" };
}
