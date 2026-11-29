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
  /** the lemma entry's word class ("noun", "verb", ...) */
  lemmaPos: string;
}

// tags that make a form an inflection of its lemma; "masculine" (Lehrer of Lehrerin) is a counterpart word, not one
const INFLECTION_TAG = /\b(plural|singular|nominative|accusative|dative|genitive|first-person|second-person|third-person|present|past|preterite|participle|subjunctive|imperative|comparative|superlative|infinitive)\b/;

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

  // a phrase ("die Schweiz") is never an inflected form, and a form must be the card's own word class: "danke" with
  // an interjection meaning is "thanks", not a form of the verb danken. Untagged meanings must name the lemma.
  if (/\s/.test(front.trim())) return { kind: "keep" };
  const form = forms.find(
    (f) => f.form === front && f.lemma !== front && INFLECTION_TAG.test(f.tags ?? "") && (pos === null ? !!meaning?.includes(f.lemma) : pos === f.lemmaPos),
  );
  if (form) {
    // an adjective ending's five tags ("feminine, nominative, singular, strong, without-article") don't fit a card
    const desc = form.lemmaPos === "adj" && !/compar|superl/.test(form.tags ?? "") ? `form of ${form.lemma}` : form.tags ? `${form.tags} of ${form.lemma}` : `form of ${form.lemma}`;
    return { kind: "merge", lemma: form.lemma, formNote: `${front} = ${desc}` };
  }
  return { kind: "keep" };
}
