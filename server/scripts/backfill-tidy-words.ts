/**
 * One-off tidy of every saved word (user, 2026-11-29). Dry-run by default; prints what it would change.
 *
 * 1. Dictionary forms only. A card whose front is an inflected form joins its lemma's card as a form note
 *    ("Antworten = plural of Antwort"), the way a newly typed form already does; one in the wrong case is recased
 *    ("Antworten" with a verb meaning -> "antworten"). A form whose lemma has no card yet is only listed: add the
 *    lemma in the app and the form folds in. Merging drops the form card's own review history.
 * 2. Short meanings: compactMeaning (three synonyms, no asides, a second sense only if it fits).
 * 3. Short examples: a long example is swapped for a short one (the dictionary's own, else Tatoeba), or removed.
 * 4. One voice: a Commons recording is replaced by the app's TTS file.
 *
 * 2 and 3 skip protected cards (manual / review / mt); 1 and 4 apply to every card. Vault-linked users: the vault's
 * master.md is backed up (master.md.bak.<time>) and rewritten together with the Word rows.
 *
 * `npm run backfill:tidy-words` to preview, `npm run backfill:tidy-words -- --apply` to write.
 */
import "dotenv/config";
import { copyFile, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import type { Word } from "@prisma/client";
import { prisma } from "../src/db.js";
import { isTtsAudioPath, synthesizeTts } from "../src/services/enrichment/audio.js";
import { cleanExampleTranslation, compactMeaning, findPrimaryEntry, isPedagogicalExample } from "../src/services/enrichment/kaikki.js";
import { findTatoebaExample, isSimpleExample, wordForms } from "../src/services/enrichment/tatoeba.js";
import { type CardCuration, type CardFields, formatCardLine, shouldProtectCard } from "../src/services/vault/format.js";
import { parseMasterFile } from "../src/services/vault/parser.js";
import { appAudioDir, cardFromBlock, vaultFiles } from "../src/services/vault/sync.js";
import { atomicWrite, serializeMasterFile } from "../src/services/vault/writer.js";
import { lemmaAction } from "../src/services/vocab/lemma.js";

const apply = process.argv.includes("--apply");
const MISSING_EXAMPLE_NOTE = "No short pedagogical example was found";

type Draft = { front: string; fields: CardFields; exampleTranslation: string | null };

const fieldsOf = (w: Word): CardFields => ({
  meaning: w.meaning, ipa: w.ipa, grammar: w.grammar, form: w.form, example: w.example, audioPath: w.audioPath,
  lesson: w.lesson, curation: w.curation as CardCuration, reviewNote: w.reviewNote,
});

/** Content edits (meaning, example) leave protected cards alone, except a card flagged only for its missing example. */
function contentProtected(w: Word): boolean {
  if (w.curation === "review" && w.reviewNote?.startsWith(MISSING_EXAMPLE_NOTE)) return false;
  return shouldProtectCard(w.curation as CardCuration);
}

async function lemmaOf(w: Word) {
  const entries = await prisma.kaikkiEntry.findMany({ where: { headwordLower: w.headword.toLowerCase() }, select: { headword: true, pos: true, meaning: true } });
  const forms = await prisma.kaikkiForm.findMany({ where: { form: w.headword }, select: { form: true, tags: true, entry: { select: { headword: true, pos: true } } } });
  return lemmaAction(w.headword, w.meaning, entries, forms.map((f) => ({ form: f.form, tags: f.tags, lemma: f.entry.headword, lemmaPos: f.entry.pos })));
}

async function shortExample(w: Word): Promise<{ example: string; translation: string | null } | null> {
  const entry = await findPrimaryEntry(w.headword);
  const own = entry?.example?.trim();
  const ownTranslation = cleanExampleTranslation(entry?.exampleTranslation ?? null);
  if (own && ownTranslation && isPedagogicalExample(own) && isSimpleExample(own)) return { example: own, translation: ownTranslation };
  const t = await findTatoebaExample(w.headword, wordForms(w.headword, w));
  return t ? { example: t.de, translation: t.en } : null;
}

async function main() {
  const users = await prisma.user.findMany({ select: { id: true, vaultPath: true } });
  const counts = { merged: 0, recased: 0, noLemmaCard: 0, meanings: 0, examplesSwapped: 0, examplesRemoved: 0, audio: 0 };
  const lines: string[] = [];

  for (const user of users) {
    const words = await prisma.word.findMany({ where: { userId: user.id }, orderBy: { sortKey: "asc" } });
    const byKey = new Map(words.map((w) => [w.sortKey, w]));
    const drafts = new Map<string, Draft>(); // by word id, only changed ones
    const draftOf = (w: Word) => drafts.get(w.id) ?? { front: w.headword, fields: fieldsOf(w), exampleTranslation: w.exampleTranslation };
    const deleted = new Set<string>();
    const audioDir = user.vaultPath ? vaultFiles(user.vaultPath).audioDir : appAudioDir(user.id);

    // 1. dictionary forms
    for (const w of words) {
      const action = await lemmaOf(w);
      if (action.kind === "recase") {
        drafts.set(w.id, { ...draftOf(w), front: action.front });
        counts.recased++;
        lines.push(`recase   ${w.headword} -> ${action.front}`);
      } else if (action.kind === "merge") {
        const lemma = byKey.get(action.lemma.toLowerCase());
        if (!lemma || lemma.id === w.id) {
          counts.noLemmaCard++;
          lines.push(`no card  ${w.headword} is a form of ${action.lemma}: add "${action.lemma}" in the app to fold it in`);
          continue;
        }
        const d = draftOf(lemma);
        if (!d.fields.form?.includes(action.formNote)) {
          d.fields = { ...d.fields, form: d.fields.form ? `${d.fields.form}; ${action.formNote}` : action.formNote };
          drafts.set(lemma.id, d);
        }
        deleted.add(w.id);
        counts.merged++;
        lines.push(`merge    ${w.headword} -> ${lemma.headword} (${action.formNote})`);
      }
    }

    for (const w of words) {
      if (deleted.has(w.id)) continue;
      const d = draftOf(w);
      let changed = drafts.has(w.id);

      // 2. short meanings
      if (!contentProtected(w) && d.fields.meaning) {
        const short = compactMeaning(d.fields.meaning);
        if (short !== d.fields.meaning) {
          lines.push(`meaning  ${w.headword}: "${d.fields.meaning}" -> "${short}"`);
          d.fields = { ...d.fields, meaning: short };
          counts.meanings++;
          changed = true;
        }
      }

      // 3. short examples
      if (!contentProtected(w) && d.fields.example && !isSimpleExample(d.fields.example)) {
        const found = await shortExample(w);
        lines.push(`example  ${w.headword}: "${d.fields.example}" -> ${found ? `"${found.example}"` : "(removed)"}`);
        d.fields = { ...d.fields, example: found?.example ?? null };
        d.exampleTranslation = found?.translation ?? null;
        if (found) counts.examplesSwapped++;
        else counts.examplesRemoved++;
        changed = true;
      }

      // 4. one voice
      if (!isTtsAudioPath(d.fields.audioPath)) {
        const tts = apply ? await synthesizeTts(d.front, audioDir) : `audio/${d.front}-tts.mp3`;
        if (tts) {
          d.fields = { ...d.fields, audioPath: tts };
          counts.audio++;
          changed = true;
        }
      }
      if (changed) drafts.set(w.id, d);
    }

    if (!apply || (drafts.size === 0 && deleted.size === 0)) continue;

    // write the vault file first (backed up), then the rows, so a failed write leaves the DB matching the old file
    const master = user.vaultPath ? vaultFiles(user.vaultPath).master : null;
    const blocks = new Map<string, string>(); // word id -> new rawBlock
    for (const w of words) {
      const d = drafts.get(w.id);
      if (!d || deleted.has(w.id)) continue;
      blocks.set(w.id, formatCardLine({ front: d.front, ...d.fields }) + cardFromBlock(w.rawBlock).srLines.join(""));
    }
    if (master && existsSync(master)) {
      const parsed = parseMasterFile(await readFile(master, "utf8"));
      const deletedKeys = new Set(words.filter((w) => deleted.has(w.id)).map((w) => w.sortKey));
      const cards = parsed.cards
        .filter((c) => !deletedKeys.has(c.sortKey))
        .map((c) => {
          const w = byKey.get(c.sortKey);
          const d = w && drafts.get(w.id);
          if (!w || !d) return c;
          return { ...c, front: d.front, fields: d.fields, cardLine: formatCardLine({ front: d.front, ...d.fields }) };
        });
      await copyFile(master, `${master}.bak.${new Date().toISOString().replace(/[:.]/g, "-")}`);
      await atomicWrite(master, serializeMasterFile(parsed.headerLines, cards));
    }
    await prisma.$transaction([
      prisma.word.deleteMany({ where: { id: { in: [...deleted] } } }),
      ...[...blocks].map(([id, rawBlock]) => {
        const d = drafts.get(id)!;
        return prisma.word.update({
          where: { id },
          data: {
            headword: d.front, meaning: d.fields.meaning, form: d.fields.form, example: d.fields.example,
            exampleTranslation: d.exampleTranslation, audioPath: d.fields.audioPath, rawBlock,
          },
        });
      }),
    ]);
  }

  for (const l of lines) console.log(l);
  console.log(
    `\n${apply ? "Done" : "[dry run] Would change"}: ${counts.merged} forms merged into their lemma, ${counts.recased} recased, ` +
      `${counts.meanings} meanings shortened, ${counts.examplesSwapped} examples swapped for short ones, ` +
      `${counts.examplesRemoved} long examples removed, ${counts.audio} cards switched to the app voice. ` +
      `${counts.noLemmaCard} forms have no lemma card yet (listed above).`,
  );
  if (!apply) console.log("Run with -- --apply to write.");
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
