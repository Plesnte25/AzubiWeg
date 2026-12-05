import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowClockwise, ArrowSquareOut, CaretDown, Check, Image, MagnifyingGlass, Minus, PencilSimple, Plus, Sparkle, Trash, Warning, X } from "@phosphor-icons/react";
import { api, fetchFileBlobUrl, uploadFile } from "../../../api/client";
import type { BookCandidate, CefrLevel, SourcePreview, StudySource, StudySourceType, StudySourceUnit, StudySourceUnitLabel, TeachesTopic } from "../../../api/types";
import { Chip } from "../../../components/ui/Chip";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import { Segmented } from "../../../components/ui/Segmented";
import { Modal } from "../../../components/ui/Modal";
import { PillButton } from "../../../components/ui/PillButton";
import { toast } from "../../../components/ui/Toast";
import type { Breakpoint } from "../../../lib/useBreakpoint";
import { SOURCE_COLOR, sourceKind, sourceProgress, type SourceKind, type Station } from "./model";
import { SOURCE_ICON } from "./sourceIcons";
import { lessonDateLabel } from "../../../lib/tasks";
import { TeachesSummary, TopicPill } from "./LessonTeaches";

const eyebrow: CSSProperties = { fontSize: 12, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase" };
const field: CSSProperties = { height: 44, padding: "0 12px", border: "2.5px solid var(--line)", borderRadius: 12, background: "var(--plain)", color: "var(--plainText)", fontSize: 15, fontWeight: 600, boxSizing: "border-box", width: "100%" };
const onError = (e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong");
const area: CSSProperties = { ...field, height: 120, padding: "10px 12px", fontSize: 14, lineHeight: 1.4, resize: "vertical", fontFamily: "inherit" };

/** Mirrors the server's parseContents (server/src/services/learning/units.ts) closely enough to count the chapters
 * as you paste; the server's parse is the one that's saved. */
function contentsLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) =>
      l
        .replace(/^\s*[-•*·–]\s+/, "")
        .replace(/(?:\s*[.·…_]{2,}\s*|\t+\s*|\s{2,})\d{1,4}\s*$/, "")
        .replace(/\s*[,–-]?\s*(?:S\.|Seite|p\.|pp\.|page)\s*\d{1,4}(?:\s*[-–]\s*\d{1,4})?\s*$/i, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter((l) => l && !/^[\d\s.]+$/.test(l) && !/^(?:inhalt(?:sverzeichnis)?|contents|table of contents|inhaltsübersicht)\s*:?$/i.test(l))
    .slice(0, 300);
}

const bookMeta = (b: { authors: string[]; year?: number | null; pageCount?: number | null }) =>
  [b.authors.slice(0, 2).join(", ") || null, b.year ?? null, b.pageCount ? `${b.pageCount} pages` : null].filter(Boolean).join(" · ");

/** Sources feed Today's ticket (a lesson ticked here completes its ticket task), so the ticket and Today refresh too. */
function useSourceRefresh() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["learning"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };
}

/** A user-uploaded cover (auth-fetched) wins over the auto-fetched thumbnail URL. */
function useCover(s: StudySource): string | null {
  const [blob, setBlob] = useState<string | null>(null);
  useEffect(() => {
    if (!s.coverFileId) return;
    let url: string | null = null;
    let live = true;
    fetchFileBlobUrl(s.coverFileId)
      .then((u) => {
        url = u;
        if (live) setBlob(u);
      })
      .catch(() => {});
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [s.coverFileId]);
  return blob ?? s.coverImageUrl;
}

function Thumb({ source, height = 86 }: { source: StudySource; height?: number }) {
  const k = sourceKind(source.type);
  const Icon = SOURCE_ICON[k];
  const cover = useCover(source);
  return (
    <div
      className="relative flex items-center justify-center overflow-hidden"
      style={{
        height,
        background: SOURCE_COLOR[k],
        color: "var(--onTile)",
        borderBottom: "2.5px solid var(--line)",
        backgroundImage: cover ? `url("${cover}")` : "repeating-linear-gradient(45deg, rgba(0,0,0,.05) 0 8px, transparent 8px 16px)",
        backgroundSize: cover ? "cover" : undefined,
        backgroundPosition: "center",
      }}
    >
      {!cover && <Icon size={30} weight="fill" aria-hidden="true" />}
      <span className="absolute uppercase" style={{ top: 8, left: 8, fontSize: 10, fontWeight: 700, letterSpacing: ".1em", padding: "2px 7px", borderRadius: 999, border: "2px solid var(--line)", background: "var(--plain)", color: "var(--plainText)" }}>
        {k}
      </span>
    </div>
  );
}

function stationLabel(key: string | null, stations: Station[]): string {
  if (!key) return "no station";
  const s = stations.find((x) => x.key === key);
  return s ? `Station ${s.index}` : key.split(":")[0]!.toUpperCase();
}

// ── Library ──

export function LibraryModal({ sources, stations, bp, onClose, onOpen, onAdd }: { sources: StudySource[]; stations: Station[]; bp: Breakpoint; onClose: () => void; onOpen: (s: StudySource) => void; onAdd: () => void }) {
  const refresh = useSourceRefresh();
  const [filter, setFilter] = useState<SourceKind | "all">("all");
  const kinds = (["video", "audio", "book", "course", "article", "link"] as const).map((k) => [k, sources.filter((s) => sourceKind(s.type) === k).length] as const).filter(([, n]) => n > 0);
  const shown = filter === "all" ? sources : sources.filter((s) => sourceKind(s.type) === filter);
  const plusOne = useMutation({ mutationFn: (id: string) => api.logSourceProgress(id, 1), onSuccess: refresh, onError });
  return (
    <Modal
      title="Library"
      tag={`${sources.length} source${sources.length === 1 ? "" : "s"}`}
      subtitle="What fuels your stations. Tap +1 when you finish a unit."
      bg="var(--sky)"
      width={bp === "lg" ? 720 : 560}
      onClose={onClose}
      footer={
        <>
          <PillButton variant="secondary" style={{ minWidth: 110 }} onClick={onClose}>
            Close
          </PillButton>
          <PillButton className="flex-1" onClick={onAdd}>
            Add a source
          </PillButton>
        </>
      }
    >
      <div className="flex shrink-0 flex-wrap gap-1.5">
        <Chip size="sm" selected={filter === "all"} onClick={() => setFilter("all")}>
          All {sources.length}
        </Chip>
        {kinds.map(([k, n]) => (
          <Chip key={k} size="sm" selected={filter === k} onClick={() => setFilter(k)}>
            {k[0]!.toUpperCase() + k.slice(1)} {n}
          </Chip>
        ))}
      </div>
      <div className="grid gap-3" style={{ gridTemplateColumns: bp === "sm" ? "repeat(2,minmax(0,1fr))" : "repeat(3,minmax(0,1fr))" }}>
        {shown.map((s) => {
          const p = sourceProgress(s);
          const k = sourceKind(s.type);
          return (
            <div key={s.id} className="flex flex-col overflow-hidden" style={{ border: "2.5px solid var(--line)", borderRadius: 16, background: "var(--plain)", color: "var(--plainText)", boxShadow: "3px 3px 0 var(--shadow)" }}>
              <button type="button" onClick={() => onOpen(s)} className="cursor-pointer border-0 bg-transparent p-0 text-left" style={{ color: "inherit", font: "inherit" }}>
                <Thumb source={s} />
                <div className="flex flex-col gap-1.5" style={{ padding: "10px 12px 6px" }}>
                  <span className="line-clamp-2" style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.15 }}>
                    {s.title}
                  </span>
                  <div className="overflow-hidden" style={{ height: 8, borderRadius: 999, border: "2px solid var(--line)", background: "var(--plain2)", boxSizing: "border-box" }}>
                    <div style={{ width: `${p.pct}%`, height: "100%", background: p.pct >= 100 ? "var(--mint)" : SOURCE_COLOR[k], borderRight: p.pct && p.pct < 100 ? "2px solid var(--line)" : "none" }} />
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 600, color: "var(--plainMuted)" }}>
                    {p.label} · {stationLabel(s.stationKey, stations)}
                  </span>
                </div>
              </button>
              <button
                type="button"
                aria-label={`+1 ${s.unitLabel} on ${s.title}`}
                disabled={plusOne.isPending || (p.total !== null && p.done >= p.total)}
                onClick={() => plusOne.mutate(s.id)}
                className="m-2 mt-0 cursor-pointer self-end disabled:cursor-default disabled:opacity-40"
                style={{ height: 28, padding: "0 10px", border: "2px solid var(--line)", borderRadius: 999, background: "var(--lemon)", color: "var(--onTile)", fontWeight: 700, fontSize: 12 }}
              >
                +1
              </button>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

// ── one source ──

type SourceTab = "overview" | "lessons" | "settings";
const LEVELS: CefrLevel[] = ["a1", "a2", "b1"];
const passedTopic = (t: TeachesTopic) => t.masteryState === "passed" || t.masteryState === "mastered";

/** Every syllabus topic the source's lessons cover (tag matches + confirmed), grouped by CEFR level, with how many
 * lessons touch each. */
function topicsByLevel(source: StudySource) {
  const byId = new Map<string, TeachesTopic & { lessons: number }>();
  for (const u of source.units) for (const t of u.teaches.topics) byId.set(t.id, { ...t, lessons: (byId.get(t.id)?.lessons ?? 0) + 1 });
  return LEVELS.map((level) => ({ level, topics: [...byId.values()].filter((t) => t.level === level) })).filter((g) => g.topics.length > 0);
}

/** "Station 18 · Health (basics)", or the key's level when the station isn't on the current journey. */
function stationName(key: string, stations: Station[]): string {
  const s = stations.find((x) => x.key === key);
  return s ? `Station ${s.index} · ${s.theme}` : `${key.split(":")[0]!.toUpperCase()} · ${key.slice(key.indexOf(":") + 1)}`;
}

/** Where the station came from, in a few words. */
function stationOrigin(source: StudySource): string {
  if (source.stationPinned) return "chosen by you";
  if (source.stationFromTopics) return "from its lessons' topics";
  return "Claude's pick from its title";
}

/**
 * A source, in three tabs so nothing needs a long scroll: Overview (what it is, your progress and what's next, an
 * introduction, and what it covers), Lessons (one tidy list; a lesson opens to what you studied and its topics) and
 * Settings (ticket, station, chapters, cover). Claude links each lesson's topics once it's ticked (server:
 * auto-match.ts); when it can't, the Lessons tab says why.
 */
export function SourceModal({ source, stations, pickable, onClose }: { source: StudySource; stations: Station[]; pickable: Station[]; onClose: () => void }) {
  const refresh = useSourceRefresh();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [tab, setTab] = useState<SourceTab>("overview");
  // same query Journey already holds: whether Claude matching is set up on the server, and what's stopping it
  const { data: sourcesData } = useQuery({ queryKey: ["learning", "sources"], queryFn: api.learningSources });
  const aiMatch = !!sourcesData?.aiMatch;
  const aiIssue = aiMatch ? (sourcesData?.aiMatchIssue ?? null) : null;
  const k = sourceKind(source.type);
  const unit = useMutation({ mutationFn: (v: { id: string; done: boolean }) => api.toggleSourceUnit(source.id, v.id, v.done), onSuccess: refresh, onError });
  const del = useMutation({
    mutationFn: () => api.deleteStudySource(source.id),
    onSuccess: () => {
      toast.success("Source deleted");
      refresh();
      onClose();
    },
    onError,
  });
  const lessonsWord = source.unitLabel[0]!.toUpperCase() + source.unitLabel.slice(1);
  const toReview = source.units.reduce((n, u) => n + u.teaches.suggestions.length, 0);
  // finished but never matched: ticked before matching ran by itself, or while Claude was unavailable
  const unmatched = source.units.filter((u) => u.completedAt && !u.matchedAt);
  const matchAll = useMutation({
    mutationFn: async () => {
      let linked = 0;
      for (const u of unmatched) linked += (await api.matchUnitTopics(source.id, u.id, u.notes)).linked;
      return linked;
    },
    onSuccess: (linked) => toast.success(linked ? `Claude linked ${linked} topic${linked === 1 ? "" : "s"}` : "Matched — nothing Claude was sure about"),
    onError,
    onSettled: refresh,
  });

  return (
    <Modal
      title={source.title}
      tag={k}
      bg={SOURCE_COLOR[k]}
      width={720}
      onClose={onClose}
      footer={
        <>
          {confirmDelete ? (
            <PillButton variant="secondary" style={{ minWidth: 110, background: "var(--tomato)", color: "var(--onTile)" }} disabled={del.isPending} onClick={() => del.mutate()}>
              Really delete
            </PillButton>
          ) : (
            <PillButton variant="secondary" style={{ minWidth: 110 }} icon={<Trash size={15} weight="fill" aria-hidden="true" />} onClick={() => setConfirmDelete(true)}>
              Delete
            </PillButton>
          )}
          <PillButton className="flex-1" onClick={onClose}>
            Done
          </PillButton>
        </>
      }
    >
      <div className="shrink-0">
        <Segmented
          label="Source sections"
          value={tab}
          onChange={setTab}
          options={[
            ["overview", "Overview"],
            ["lessons", `${lessonsWord}${source.units.length ? ` · ${source.units.length}` : ""}${toReview ? " ✦" : ""}`],
            ["settings", "Settings"],
          ]}
        />
      </div>
      {tab === "overview" && <SourceOverview source={source} stations={stations} onLessons={() => setTab("lessons")} />}
      {tab === "lessons" && (
        <div className="flex shrink-0 flex-col gap-2">
          {aiIssue && (
            <div className="flex items-start gap-2" style={{ ...section, padding: "10px 12px", background: "var(--plain2)" }} role="status">
              <Warning size={16} weight="fill" aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
              <span className="flex flex-col items-start gap-1" style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.4 }}>
                {aiIssue}. You can still add topics by hand.
                {unmatched.length > 0 && (
                  <button type="button" disabled={matchAll.isPending} onClick={() => matchAll.mutate()} className="cursor-pointer border-0 bg-transparent p-0" style={{ ...smallButton, color: "inherit", textDecoration: "underline" }}>
                    {matchAll.isPending ? "Trying…" : "Try again"}
                  </button>
                )}
              </span>
            </div>
          )}
          {aiMatch && !aiIssue && unmatched.length > 1 && (
            <PillButton height={38} variant="secondary" className="self-start" icon={<Sparkle size={14} weight="fill" aria-hidden="true" />} disabled={matchAll.isPending} onClick={() => matchAll.mutate()}>
              {matchAll.isPending ? "Matching…" : `Match ${unmatched.length} finished ${source.unitLabel} with Claude`}
            </PillButton>
          )}
          {source.units.length === 0 && source.completedUnits > 0 && <ListUnits source={source} />}
          {source.units.length > 0 && (
            <div className="flex flex-col" style={{ ...section, padding: 0, overflow: "hidden" }}>
              {source.units.map((u, i) => (
                <UnitRow
                  key={u.id}
                  sourceId={source.id}
                  unit={u}
                  unitLabel={source.unitLabel}
                  aiMatch={aiMatch && !aiIssue}
                  first={i === 0}
                  date={source.plan.dates[u.id] ?? null}
                  next={source.plan.nextUnitId === u.id}
                  onToggle={(done) => unit.mutate({ id: u.id, done })}
                />
              ))}
            </div>
          )}
          {(source.units.length > 0 || source.completedUnits === 0) && <AddUnit source={source} />}
        </div>
      )}
      {tab === "settings" && <SourceSettings source={source} stations={stations} pickable={pickable} />}
    </Modal>
  );
}

/** A counter-only source ("14/40 episodes"): turn it into a list so each one can hold what you studied. */
function ListUnits({ source }: { source: StudySource }) {
  const refresh = useSourceRefresh();
  const count = Math.max(source.totalUnits ?? 0, source.completedUnits);
  const list = useMutation({
    mutationFn: () => api.updateStudySource(source.id, { listUnits: true }),
    onSuccess: () => {
      toast.success(`${count} ${source.unitLabel} listed — rename them as you go`);
      refresh();
    },
    onError,
  });
  return (
    <div className="flex flex-col gap-2" style={section}>
      <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.45 }}>
        You're counting this one ({sourceProgress(source).label}) without a list. List the {source.unitLabel} to name each one, note what you studied
        in it and match it to your syllabus. Your {source.completedUnits} done stay ticked.
      </span>
      <PillButton height={40} className="self-start" icon={<Plus size={14} weight="bold" aria-hidden="true" />} disabled={list.isPending} onClick={() => list.mutate()}>
        List the {source.unitLabel} ({count})
      </PillButton>
    </div>
  );
}

const section: CSSProperties = { border: "2.5px solid var(--line)", borderRadius: 16, background: "var(--plain)", color: "var(--plainText)", padding: 14 };
const sectionTitle: CSSProperties = { fontSize: 13, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase" };

/** Overview: one header card (what it is, progress, what's next), the introduction, and what it covers. */
function SourceOverview({ source, stations, onLessons }: { source: StudySource; stations: Station[]; onLessons: () => void }) {
  const refresh = useSourceRefresh();
  const [editing, setEditing] = useState(false);
  const p = sourceProgress(source);
  const k = sourceKind(source.type);
  const Icon = SOURCE_ICON[k];
  const cover = useCover(source);
  const log = useMutation({ mutationFn: (d: number) => api.logSourceProgress(source.id, d), onSuccess: refresh, onError });
  const groups = topicsByLevel(source);
  const toReview = source.units.reduce((n, u) => n + u.teaches.suggestions.length, 0);
  const next = source.units.find((u) => u.id === source.plan.nextUnitId) ?? null;
  const nextDate = next ? source.plan.dates[next.id] : undefined;
  const link: CSSProperties = { font: "inherit", color: "inherit", fontWeight: 700, textDecoration: "underline" };

  if (editing) return <SourceDetailsForm source={source} onDone={() => setEditing(false)} />;

  return (
    <div className="flex shrink-0 flex-col gap-3">
      <div className="flex gap-3.5" style={section}>
        <div
          className="flex shrink-0 items-center justify-center overflow-hidden"
          style={{
            width: 84,
            height: 112,
            borderRadius: 10,
            border: "2.5px solid var(--line)",
            background: SOURCE_COLOR[k],
            color: "var(--onTile)",
            backgroundImage: cover ? `url("${cover}")` : undefined,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          {!cover && <Icon size={30} weight="fill" aria-hidden="true" />}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          {/* the title is the window's own heading; the card adds who made it, the level, progress and what's next */}
          <span className="flex min-w-0 flex-wrap items-center gap-1.5" style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.4 }}>
            <span style={{ textTransform: "capitalize" }}>{k}</span>
            {source.provider ? <span>· {source.provider}</span> : <span style={{ color: "var(--plainMuted)" }}>· no author yet</span>}
            {source.level && (
              <span style={{ padding: "1px 8px", borderRadius: 999, border: "2px solid var(--line)", background: "var(--lemon)", color: "var(--onTile)", fontSize: 12.5, fontWeight: 700 }}>
                {source.level.toUpperCase()}
              </span>
            )}
            <button type="button" onClick={() => setEditing(true)} aria-label="Edit details" title="Edit details" className="ml-auto flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0" style={smallButton}>
              <PencilSimple size={13} weight="fill" aria-hidden="true" />
              Edit
            </button>
          </span>
          <div className="flex items-center justify-between" style={{ fontSize: 15, fontWeight: 700 }}>
            <span>{p.label}</span>
            {p.total ? <span>{p.pct}%</span> : null}
          </div>
          <ProgressBar value={p.total ? p.pct : 0} label={`${source.title} progress`} track="var(--plain2)" />
          {source.units.length === 0 ? (
            <div className="mt-1 flex gap-1.5">
              <PillButton height={34} variant="secondary" icon={<Minus size={13} weight="bold" aria-hidden="true" />} disabled={log.isPending || p.done <= 0} onClick={() => log.mutate(-1)}>
                1
              </PillButton>
              <PillButton height={34} icon={<Plus size={13} weight="bold" aria-hidden="true" />} disabled={log.isPending || (p.total !== null && p.done >= p.total)} onClick={() => log.mutate(1)}>
                1 {singular(source.unitLabel)}
              </PillButton>
            </div>
          ) : (
            <span style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.4 }}>
              {!next ? (
                `Every ${singular(source.unitLabel)} is done.`
              ) : (
                <>
                  <span style={{ color: "var(--plainMuted)" }}>Next: </span>
                  {next.position + 1}. {next.title}
                  {source.dailyLesson && nextDate ? ` · ${lessonDateLabel(nextDate)}` : ""}
                  {source.dailyLesson && source.plan.finishDate && (
                    <span style={{ color: "var(--plainMuted)" }}> · done by {lessonDateLabel(source.plan.finishDate)}</span>
                  )}
                </>
              )}
            </span>
          )}
        </div>
      </div>

      {(source.notes || source.url) && (
        <div className="flex flex-col gap-1.5" style={section}>
          {source.notes && (
            <p className="m-0" style={{ fontSize: 15, fontWeight: 500, lineHeight: 1.5, whiteSpace: "pre-line" }}>
              {source.notes}
            </p>
          )}
          {source.url && (
            <a href={source.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 self-start" style={{ fontSize: 14, fontWeight: 700, color: "inherit" }}>
              <ArrowSquareOut size={15} weight="bold" aria-hidden="true" />
              Open the source
            </a>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2.5" style={section}>
        <span style={sectionTitle}>What it covers</span>
        {source.stationKey && (
          <span style={{ fontSize: 14.5, fontWeight: 600 }}>
            Fuels {stationName(source.stationKey, stations)}
            <span style={{ color: "var(--plainMuted)" }}> · {stationOrigin(source)}</span>
          </span>
        )}
        {groups.length === 0 ? (
          <span style={{ fontSize: 14.5, fontWeight: 500, color: "var(--plainMuted)", lineHeight: 1.45 }}>
            No syllabus topics yet. Tick {source.unitLabel} as you finish them and Claude links the topics they teach, or{" "}
            <button type="button" onClick={onLessons} className="cursor-pointer border-0 bg-transparent p-0" style={link}>
              add them by hand
            </button>
            .
          </span>
        ) : (
          groups.map((g) => {
            const done = g.topics.filter(passedTopic).length;
            return (
              <div key={g.level} className="flex flex-col gap-1.5">
                <span style={{ fontSize: 14.5, fontWeight: 700 }}>
                  {g.level.toUpperCase()} · {g.topics.length} topic{g.topics.length === 1 ? "" : "s"}
                  <span style={{ color: "var(--plainMuted)", fontWeight: 600 }}> · {done} done</span>
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {g.topics.map((t) => (
                    <TopicPill key={t.id} topic={t} suffix={t.lessons > 1 ? ` · ${t.lessons} ${source.unitLabel}` : undefined} />
                  ))}
                </div>
              </div>
            );
          })
        )}
        {toReview > 0 && (
          <button type="button" onClick={onLessons} className="inline-flex cursor-pointer items-center gap-1.5 self-start border-0 bg-transparent p-0" style={{ fontSize: 14, fontWeight: 700, color: "inherit" }}>
            <Sparkle size={14} weight="fill" aria-hidden="true" />
            {toReview} more Claude isn't sure about: check them in {source.unitLabel}
          </button>
        )}
      </div>
    </div>
  );
}

/** "Edit details": title, author / channel, CEFR level and a short introduction (the source's notes). */
function SourceDetailsForm({ source, onDone }: { source: StudySource; onDone: () => void }) {
  const refresh = useSourceRefresh();
  const [title, setTitle] = useState(source.title);
  const [provider, setProvider] = useState(source.provider ?? "");
  const [level, setLevel] = useState<CefrLevel | null>(source.level);
  const [intro, setIntro] = useState(source.notes ?? "");
  const save = useMutation({
    mutationFn: () => api.updateStudySource(source.id, { title: title.trim(), provider: provider.trim() || null, level, notes: intro.trim() || null }),
    onSuccess: () => {
      toast.success("Details saved");
      refresh();
      onDone();
    },
    onError,
  });
  const label: CSSProperties = { fontSize: 14, fontWeight: 700 };
  return (
    <div className="flex shrink-0 flex-col gap-3" style={section}>
      <label className="flex flex-col gap-1">
        <span style={label}>Title</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} autoFocus style={field} />
      </label>
      <label className="flex flex-col gap-1">
        <span style={label}>Author / channel / publisher</span>
        <input value={provider} onChange={(e) => setProvider(e.target.value)} maxLength={120} placeholder="e.g. Hueber, Easy German, DW" style={field} />
      </label>
      <div className="flex flex-col gap-1">
        <span style={label}>Level</span>
        <div className="flex flex-wrap gap-1.5">
          {LEVELS.map((l) => (
            <Chip key={l} size="sm" selected={level === l} onClick={() => setLevel(l)}>
              {l.toUpperCase()}
            </Chip>
          ))}
          <Chip size="sm" selected={level === null} onClick={() => setLevel(null)}>
            Not set
          </Chip>
        </div>
      </div>
      <label className="flex flex-col gap-1">
        <span style={label}>Introduction</span>
        <textarea
          value={intro}
          onChange={(e) => setIntro(e.target.value)}
          maxLength={1000}
          placeholder="What it is, what it's good for, how you use it."
          style={{ ...area, fontSize: 15 }}
        />
        <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--plainMuted)" }}>{intro.length}/1000</span>
      </label>
      <div className="flex gap-2">
        <PillButton height={42} variant="secondary" onClick={onDone}>
          Cancel
        </PillButton>
        <PillButton height={42} className="flex-1" disabled={!title.trim() || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Saving…" : "Save details"}
        </PillButton>
      </div>
    </div>
  );
}

/** Settings: the daily lesson on your ticket, the station it fuels, and its chapters, cover and details. */
function SourceSettings({ source, stations, pickable }: { source: StudySource; stations: Station[]; pickable: Station[] }) {
  const refresh = useSourceRefresh();
  const fileRef = useRef<HTMLInputElement>(null);
  const k = sourceKind(source.type);
  const [choosing, setChoosing] = useState(false);
  const link = useMutation({
    mutationFn: (v: { stationKey: string | null } | { stationAuto: true }) => api.updateStudySource(source.id, v),
    onSuccess: (_, v) => {
      if ("stationAuto" in v) toast.success("The station follows its topics again");
      else toast.success(v.stationKey ? `Fuels ${stationLabel(v.stationKey, stations)}` : "Unlinked from its station");
      setChoosing(false);
      refresh();
    },
    onError,
  });
  const cover = useMutation({
    mutationFn: async (file: File) => {
      const uploaded = await uploadFile(file, { kind: "source_cover", studySourceId: source.id });
      return api.updateStudySource(source.id, { coverFileId: uploaded.id });
    },
    onSuccess: () => {
      toast.success("Cover updated");
      refresh();
    },
    onError,
  });
  const refetchCover = useMutation({
    mutationFn: () => api.updateStudySource(source.id, { refetchCover: true }),
    onSuccess: (res) => {
      if (res.source.coverImageUrl) toast.success("Cover fetched from the link");
      else toast.info("The link has no cover image");
      refresh();
    },
    onError,
  });
  // fill what's still empty (author, cover, page count) by looking the source up again — e.g. a book saved before
  // lookups worked
  const fetchDetails = useMutation({
    mutationFn: () => api.updateStudySource(source.id, { refetchDetails: true }),
    onSuccess: () => {
      toast.success("Details filled in");
      refresh();
    },
    onError: () => toast.info("Couldn't find details for this one — edit them by hand"),
  });
  const missingDetails = !source.provider || (!source.coverImageUrl && !source.coverFileId) || (!source.totalUnits && source.units.length === 0);
  const choices = [...new Map([...pickable, ...stations.filter((s) => s.key === source.stationKey)].map((s) => [s.key, s])).values()];
  const daily = useMutation({
    mutationFn: (data: { dailyLesson?: boolean; minutesPerUnit?: number | null }) => api.updateStudySource(source.id, data),
    onSuccess: (_, data) => {
      if (data.dailyLesson !== undefined) toast.success(data.dailyLesson ? "A lesson goes on your ticket every study day" : "Off your daily ticket");
      refresh();
    },
    onError,
  });
  const auto = !source.stationPinned;
  const autoNote = source.stationFromTopics
    ? "the station most of its lessons' topics belong to. It moves as Claude links more."
    : source.stationKey
      ? `Claude's pick from its title and ${source.unitLabel}, until its ${source.unitLabel} have topics.`
      : `none yet. It gets one once its ${source.unitLabel} have topics.`;
  return (
    <div className="flex shrink-0 flex-col gap-3">
      {source.units.length > 0 && (
        <div style={section}>
          <DailyLesson source={source} pending={daily.isPending} onChange={(d) => daily.mutate(d)} />
        </div>
      )}
      <div className="flex flex-col gap-2" style={section}>
        <span style={sectionTitle}>Fuel for station</span>
        <span style={{ fontSize: 15, fontWeight: 700 }}>
          {source.stationKey ? stationName(source.stationKey, stations) : "No station"}
          <span style={{ fontSize: 14, fontWeight: 600, color: "var(--plainMuted)" }}>
            {" "}
            · {auto ? `automatic: ${autoNote}` : "chosen by you."}
          </span>
        </span>
        <div className="flex flex-wrap gap-1.5">
          <Chip size="sm" selected={auto} disabled={link.isPending} onClick={() => !auto && link.mutate({ stationAuto: true })}>
            <Sparkle size={12} weight="fill" aria-hidden="true" /> Automatic
          </Chip>
          <Chip size="sm" selected={!auto || choosing} disabled={link.isPending} onClick={() => setChoosing((v) => !v)}>
            Choose by hand
          </Chip>
        </div>
        {(choosing || !auto) && (
          <div className="flex flex-wrap gap-1.5" style={{ paddingTop: 4, borderTop: "2px dashed var(--line)" }}>
            {choices.map((s) => (
              <Chip key={s.key} size="sm" selected={!auto && source.stationKey === s.key} disabled={link.isPending} onClick={() => link.mutate({ stationKey: s.key })}>
                Station {s.index} · {s.theme}
              </Chip>
            ))}
            <Chip size="sm" selected={!auto && !source.stationKey} disabled={link.isPending} onClick={() => link.mutate({ stationKey: null })}>
              No station
            </Chip>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2" style={section}>
        <span style={sectionTitle}>{k === "book" ? "Chapters, cover and details" : "Cover and details"}</span>
        {k === "book" && <BookChapters source={source} />}
        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && cover.mutate(e.target.files[0])} />
          <PillButton height={40} variant="secondary" icon={<Image size={15} weight="fill" aria-hidden="true" />} disabled={cover.isPending} onClick={() => fileRef.current?.click()}>
            {source.coverFileId ? "Change cover" : "Add cover"}
          </PillButton>
          {source.url && !source.coverFileId && (
            <PillButton
              height={40}
              variant="secondary"
              icon={<ArrowClockwise size={15} weight="bold" aria-hidden="true" />}
              disabled={refetchCover.isPending}
              onClick={() => refetchCover.mutate()}
              aria-label="Fetch the cover from the link again"
            >
              Refresh cover
            </PillButton>
          )}
          {missingDetails && (source.type === "book" || source.type === "audio" || !!source.url) && (
            <PillButton
              height={40}
              variant="secondary"
              icon={<MagnifyingGlass size={15} weight="bold" aria-hidden="true" />}
              disabled={fetchDetails.isPending}
              onClick={() => fetchDetails.mutate()}
            >
              {fetchDetails.isPending ? "Looking…" : "Fetch details"}
            </PillButton>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * A book's chapters from its table of contents: paste it (one chapter per line) and the units take those titles.
 * Renaming keeps each chapter's tick; a book still tracked in pages switches to chapters and starts its progress
 * over, since a page count says nothing about which chapter you're on.
 */
function BookChapters({ source }: { source: StudySource }) {
  const refresh = useSourceRefresh();
  const inPages = source.unitLabel === "pages";
  const [draft, setDraft] = useState<string | null>(null);
  const lines = draft === null ? [] : contentsLines(draft);
  const save = useMutation({
    mutationFn: (text: string) => api.updateStudySource(source.id, { contents: text }),
    onSuccess: (r) => {
      toast.success(`${r.source.units.length} chapters saved`);
      setDraft(null);
      refresh();
    },
    onError,
  });
  if (draft === null) {
    return (
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {inPages && (
          <span className="min-w-0 flex-1" style={{ fontSize: 13, fontWeight: 600 }}>
            Tracked in pages. Paste the table of contents to follow it chapter by chapter instead.
          </span>
        )}
        <PillButton
          height={40}
          variant="secondary"
          icon={<PencilSimple size={15} weight="bold" aria-hidden="true" />}
          onClick={() => setDraft(inPages ? "" : source.units.map((u) => u.title).join("\n"))}
        >
          {inPages ? "Switch to chapters" : source.units.length > 0 ? "Edit chapters" : "Add chapters"}
        </PillButton>
      </div>
    );
  }
  return (
    <label className="flex shrink-0 flex-col gap-1.5">
      <span style={eyebrow}>Contents · {lines.length} chapter{lines.length === 1 ? "" : "s"}</span>
      <textarea
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={"One chapter per line:\nLektion 1: Hallo!\nLektion 2: Ich bin Journalistin.\n…"}
        lang="de"
        style={{ ...area, height: 180 }}
      />
      {inPages && source.completedUnits > 0 && (
        <span style={{ fontSize: 12, fontWeight: 600 }}>Your page progress ({source.completedUnits} pages) starts over in chapters.</span>
      )}
      <div className="flex gap-2">
        <PillButton height={40} variant="secondary" onClick={() => setDraft(null)}>
          Cancel
        </PillButton>
        <PillButton height={40} className="flex-1" disabled={lines.length === 0 || save.isPending} onClick={() => save.mutate(draft)}>
          {save.isPending ? "Saving…" : `Save ${lines.length} chapter${lines.length === 1 ? "" : "s"}`}
        </PillButton>
      </div>
    </label>
  );
}

/**
 * The source's place on Today's ticket: the Daily lesson switch, minutes per lesson, and what's next — the next
 * lesson's date and when the source is finished at one lesson per study day.
 */
function DailyLesson({ source, pending, onChange }: { source: StudySource; pending: boolean; onChange: (d: { dailyLesson?: boolean; minutesPerUnit?: number | null }) => void }) {
  const { plan } = source;
  const [minutes, setMinutes] = useState<string | null>(null);
  const next = source.units.find((u) => u.id === plan.nextUnitId) ?? null;
  const commitMinutes = () => {
    if (minutes === null) return;
    const n = Math.round(Number(minutes));
    setMinutes(null);
    if (!minutes.trim()) return onChange({ minutesPerUnit: null });
    if (Number.isFinite(n) && n >= 1 && n <= 600 && n !== plan.minutesPerUnit) onChange({ minutesPerUnit: n === plan.defaultMinutesPerUnit ? null : n });
  };
  return (
    <div className="flex shrink-0 flex-col gap-2">
      <span style={eyebrow}>Daily lesson</span>
      <div className="flex flex-wrap items-center gap-2">
        <Chip size="sm" selected={source.dailyLesson} disabled={pending} onClick={() => onChange({ dailyLesson: true })}>
          On my ticket
        </Chip>
        <Chip size="sm" selected={!source.dailyLesson} disabled={pending} onClick={() => onChange({ dailyLesson: false })}>
          Off
        </Chip>
        <label className="flex items-center gap-1.5" style={{ fontSize: 13, fontWeight: 700 }}>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={600}
            value={minutes ?? String(plan.minutesPerUnit)}
            onChange={(e) => setMinutes(e.target.value)}
            onBlur={commitMinutes}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            aria-label={`Minutes per ${source.unitLabel.replace(/s$/, "")}`}
            style={{ width: 60, height: 30, padding: "0 6px", border: "2px solid var(--line)", borderRadius: 10, background: "var(--plain)", color: "var(--plainText)", fontWeight: 700, fontSize: 13, textAlign: "center" }}
          />
          min per {source.unitLabel.replace(/s$/, "")}
        </label>
      </div>
      <span style={{ fontSize: 13, fontWeight: 600 }}>
        {!next
          ? "Every lesson is done."
          : source.dailyLesson && plan.dates[next.id]
            ? `Next: ${next.position + 1}. ${next.title} · ${lessonDateLabel(plan.dates[next.id]!)}. One a study day, finished by ${lessonDateLabel(plan.finishDate!)}.`
            : `Next: ${next.position + 1}. ${next.title}. Switch on to get one on your ticket every study day.`}
      </span>
    </div>
  );
}

/** "chapter" from "chapters" — the source's own word for one unit. */
const singular = (label: StudySourceUnitLabel) => label.replace(/s$/, "");

const smallButton: CSSProperties = { color: "var(--plainMuted)", fontSize: 13.5, fontWeight: 700 };
const smallArea: CSSProperties = { resize: "vertical", padding: "8px 10px", border: "2px solid var(--line)", borderRadius: 10, background: "var(--plain2)", color: "var(--plainText)", fontSize: 15, lineHeight: 1.45, fontFamily: "inherit" };
const muted: CSSProperties = { fontSize: 13.5, fontWeight: 600, color: "var(--plainMuted)", lineHeight: 1.4 };

/** A lesson's topics as one line of text for the closed row: "Body parts · Saying what hurts +2". */
function topicLine(topics: TeachesTopic[]): string {
  const shown = topics.slice(0, 2).map((t) => t.title);
  return shown.join(" · ") + (topics.length > 2 ? ` +${topics.length - 2}` : "");
}

/**
 * One lesson, as a row of the lesson list: its checkbox, the title and when it comes up, and one quiet line of the
 * topics it covers. Tapping the title opens it: the description, the source's own tags, the topics (Claude's links
 * and the ones it isn't sure about), what you studied, and the edit links.
 */
function UnitRow({
  sourceId,
  unit,
  unitLabel,
  aiMatch,
  first,
  date,
  next,
  onToggle,
}: {
  sourceId: string;
  unit: StudySourceUnit;
  unitLabel: StudySourceUnitLabel;
  aiMatch: boolean;
  first: boolean;
  date: string | null;
  next: boolean;
  onToggle: (done: boolean) => void;
}) {
  const refresh = useSourceRefresh();
  const done = !!unit.completedAt;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (text: string) => api.updateUnitDescription(sourceId, unit.id, text.trim() || null),
    onSuccess: () => {
      setDraft(null);
      refresh();
    },
    onError,
  });
  const rename = useMutation({
    mutationFn: (text: string) => api.updateUnitTitle(sourceId, unit.id, text.trim()),
    onSuccess: () => {
      setTitle(null);
      refresh();
    },
    onError,
  });
  const { topics, suggestions } = unit.teaches;
  return (
    <div className="flex items-start gap-2.5" style={{ padding: "11px 14px", borderTop: first ? "none" : "2px dashed var(--line)", background: open ? "var(--plain2)" : undefined }}>
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={`${unit.title}: ${done ? "done" : "not done"}`}
        onClick={() => onToggle(!done)}
        className="flex shrink-0 cursor-pointer items-center justify-center p-0"
        style={{ width: 24, height: 24, marginTop: 1, borderRadius: 7, border: "2.5px solid var(--line)", background: done ? "var(--mint)" : "var(--plain)", color: "var(--onTile)" }}
      >
        {done && <Check size={13} weight="bold" aria-hidden="true" />}
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {title !== null ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && title.trim()) rename.mutate(title);
                if (e.key === "Escape") {
                  // cancels the rename, not the whole modal (Modal listens on document)
                  e.stopPropagation();
                  setTitle(null);
                }
              }}
              maxLength={200}
              autoFocus
              aria-label={`Name of ${singular(unitLabel)} ${unit.position + 1}`}
              style={{ ...field, height: 38, fontSize: 15, flex: "1 1 160px", width: "auto" }}
            />
            <PillButton height={34} disabled={!title.trim() || rename.isPending} onClick={() => rename.mutate(title)}>
              Save
            </PillButton>
            <PillButton height={34} variant="secondary" onClick={() => setTitle(null)}>
              Cancel
            </PillButton>
          </div>
        ) : (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="flex cursor-pointer flex-col gap-0.5 border-0 bg-transparent p-0 text-left"
            style={{ color: "inherit", font: "inherit" }}
          >
            <span className="flex w-full min-w-0 items-start gap-2">
              <span className={open ? "min-w-0 flex-1" : "line-clamp-2 min-w-0 flex-1"} style={{ fontSize: 15.5, fontWeight: 700, lineHeight: 1.35, opacity: done ? 0.55 : 1 }}>
                {unit.position + 1}. {unit.title}
              </span>
              {date && !done && (
                <span
                  className="shrink-0"
                  style={{ padding: "1px 7px", borderRadius: 999, border: "2px solid var(--line)", background: next ? "var(--lemon)" : "transparent", color: next ? "var(--onTile)" : "inherit", fontSize: 12, fontWeight: 700 }}
                >
                  {lessonDateLabel(date)}
                </span>
              )}
              <CaretDown size={14} weight="bold" aria-hidden="true" className="shrink-0" style={{ marginTop: 3, transform: open ? "rotate(180deg)" : undefined, color: "var(--plainMuted)" }} />
            </span>
            {!open && (topics.length > 0 || suggestions.length > 0) && (
              <span className="flex min-w-0 items-center gap-1.5" style={muted}>
                {topics.length > 0 && <span className="min-w-0 truncate">{topicLine(topics)}</span>}
                {suggestions.length > 0 && (
                  <span className="inline-flex shrink-0 items-center gap-0.5" style={{ color: "var(--plainText)" }}>
                    <Sparkle size={11} weight="fill" aria-hidden="true" />
                    {suggestions.length} to check
                  </span>
                )}
              </span>
            )}
          </button>
        )}
        {open && (
          <div className="flex flex-col gap-2.5" style={{ marginTop: 4 }}>
            {draft !== null ? (
              <div className="flex flex-col gap-1.5">
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={2000}
                  rows={3}
                  autoFocus
                  aria-label={`What ${unit.title} covers`}
                  placeholder="What this lesson covers…"
                  style={smallArea}
                />
                <div className="flex gap-1.5">
                  <PillButton height={34} disabled={save.isPending} onClick={() => save.mutate(draft)}>
                    Save
                  </PillButton>
                  <PillButton height={34} variant="secondary" onClick={() => setDraft(null)}>
                    Cancel
                  </PillButton>
                </div>
              </div>
            ) : (
              unit.description && (
                <span style={{ fontSize: 14.5, fontWeight: 500, lineHeight: 1.45, color: "var(--plainMuted)", whiteSpace: "pre-line" }}>{unit.description}</span>
              )
            )}
            {/* the source's own tags (grammar, culture, new words); the topics get their own editable block below */}
            <TeachesSummary teaches={{ ...unit.teaches, topics: [] }} full />
            <UnitStudy sourceId={sourceId} unit={unit} unitLabel={unitLabel} aiMatch={aiMatch} />
            {draft === null && (
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                <button type="button" onClick={() => setDraft(unit.description ?? "")} className="flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0" style={smallButton}>
                  <PencilSimple size={12} weight="fill" aria-hidden="true" />
                  {unit.description ? "Edit description" : "Add a description"}
                </button>
                {title === null && (
                  <button type="button" onClick={() => setTitle(unit.title)} className="flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0" style={smallButton}>
                    <PencilSimple size={12} weight="fill" aria-hidden="true" />
                    Rename
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** How long after ticking a lesson "Claude is matching…" is believable; past it the match failed or was skipped. */
const MATCHING_GRACE_MS = 90_000;

/**
 * An open lesson's topics and note. Claude links the topics it's sure of once the lesson is ticked (server:
 * auto-match.ts) — marked ✦ and removable like any other — and offers the ones it isn't sure about to confirm or
 * dismiss. "+ Add topic" picks one by hand. "What I studied" saves when you leave it, and a changed note is matched
 * again. Topics count once the lesson is done: one without an exercise completes, one with an exercise goes on
 * today's ticket so passing it is the last step (server: unit-topics.ts).
 */
function UnitStudy({ sourceId, unit, unitLabel, aiMatch }: { sourceId: string; unit: StudySourceUnit; unitLabel: StudySourceUnitLabel; aiMatch: boolean }) {
  const refresh = useSourceRefresh();
  const [notes, setNotes] = useState(unit.notes ?? "");
  const [picking, setPicking] = useState(false);
  const done = !!unit.completedAt;
  const { topics, suggestions } = unit.teaches;
  const saveNotes = useMutation({
    mutationFn: () => api.updateUnitNotes(sourceId, unit.id, notes.trim() || null),
    onSuccess: refresh,
    onError,
  });
  const match = useMutation({
    mutationFn: () => api.matchUnitTopics(sourceId, unit.id, notes.trim() || null),
    onSuccess: (r) => {
      if (r.found === 0) toast.info("Claude found no clear syllabus topics — add one by hand if you like");
      refresh();
    },
    onError,
  });
  const change = useMutation({
    mutationFn: (c: Partial<{ confirm: string[]; reject: string[]; add: string[]; remove: string[] }>) => api.updateUnitTopics(sourceId, unit.id, c),
    onSuccess: (_, c) => {
      const added = (c.confirm?.length ?? 0) + (c.add?.length ?? 0);
      if (added > 0 && done) toast.success("Counted toward your syllabus");
      refresh();
    },
    onError,
  });
  const busy = change.isPending;
  const commitNotes = () => {
    if (notes.trim() !== (unit.notes ?? "").trim()) saveNotes.mutate();
  };
  const matching = aiMatch && done && !unit.matchedAt && (match.isPending || saveNotes.isPending || Date.now() - Date.parse(unit.completedAt!) < MATCHING_GRACE_MS);
  const status = !aiMatch
    ? null
    : matching
      ? "Claude is matching this to your syllabus…"
      : !done
        ? `Claude links the topics when you tick this ${singular(unitLabel)}.`
        : null;
  const hasExercise = [...topics, ...suggestions].some((t) => t.exercise && !passedTopic(t));
  const tinyButton = (label: string, onClick: () => void, icon: ReactNode) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={busy}
      onClick={onClick}
      className="flex shrink-0 cursor-pointer items-center border-0 bg-transparent p-0.5"
      style={{ color: "var(--plainText)" }}
    >
      {icon}
    </button>
  );

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-col gap-1.5">
        <span style={{ fontSize: 13.5, fontWeight: 700 }}>Topics</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {topics.map((t) => (
            <span key={t.id} className="inline-flex items-center gap-0.5">
              <TopicPill topic={t} suffix={t.exercise && !passedTopic(t) ? " · exercise" : undefined} byClaude={t.byClaude} />
              {tinyButton(`Remove ${t.title}`, () => change.mutate({ remove: [t.id] }), <X size={12} weight="bold" aria-hidden="true" style={{ color: "var(--plainMuted)" }} />)}
            </span>
          ))}
          {suggestions.map((t) => (
            <span
              key={t.id}
              className="inline-flex items-center gap-1"
              title={t.reason ? `Claude isn't sure: ${t.reason}` : "Claude isn't sure about this one"}
              style={{ padding: "1px 4px 1px 8px", borderRadius: 999, border: "2px dashed var(--line)", fontSize: 13, fontWeight: 700, lineHeight: 1.35 }}
            >
              <Sparkle size={11} weight="fill" aria-hidden="true" />
              {t.title}
              <span style={{ opacity: 0.6 }}>· {t.level.toUpperCase()}?</span>
              {tinyButton(`Yes, it covers ${t.title}`, () => change.mutate({ confirm: [t.id] }), <Check size={13} weight="bold" aria-hidden="true" />)}
              {tinyButton(`No, it doesn't cover ${t.title}`, () => change.mutate({ reject: [t.id] }), <X size={12} weight="bold" aria-hidden="true" />)}
            </span>
          ))}
          {!picking && (
            <button type="button" onClick={() => setPicking(true)} className="flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0" style={smallButton}>
              <Plus size={12} weight="bold" aria-hidden="true" />
              Add topic
            </button>
          )}
        </div>
        {picking && (
          <TopicPicker
            exclude={new Set([...topics, ...suggestions].map((t) => t.id))}
            busy={busy}
            onPick={(id) => change.mutate({ add: [id] }, { onSuccess: () => setPicking(false) })}
            onClose={() => setPicking(false)}
          />
        )}
        {status && <span style={muted}>{status}</span>}
        {!status && aiMatch && done && !unit.matchedAt && (
          <button type="button" disabled={match.isPending} onClick={() => match.mutate()} className="flex cursor-pointer items-center gap-1 self-start border-0 bg-transparent p-0" style={smallButton}>
            <Sparkle size={12} weight="fill" aria-hidden="true" />
            Match with Claude now
          </button>
        )}
        {suggestions.length > 0 && <span style={muted}>✦ dashed = Claude isn't sure. Tap ✓ if it's right.</span>}
        {hasExercise && (
          <span style={muted}>{done ? "Topics with an exercise go on today's ticket: pass the exercise to finish them." : `Topics with an exercise go on your ticket once you tick this ${singular(unitLabel)}.`}</span>
        )}
      </div>
      <label className="flex flex-col gap-1">
        <span style={{ fontSize: 13.5, fontWeight: 700 }}>
          What I studied <span style={{ fontWeight: 600, color: "var(--plainMuted)" }}>· {aiMatch ? "helps Claude match it" : "optional"}</span>
        </span>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={commitNotes}
          maxLength={5000}
          rows={2}
          lang="de"
          placeholder="e.g. Dativ-Präpositionen (mit, nach, aus), Körperteile, einen Termin beim Arzt machen"
          style={smallArea}
        />
        {saveNotes.isPending && <span style={muted}>Saving…</span>}
      </label>
    </div>
  );
}

/** "+ Add topic": search your syllabus by title or theme and pick one. Works without Claude. */
function TopicPicker({ exclude, busy, onPick, onClose }: { exclude: Set<string>; busy: boolean; onPick: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const { data, isLoading } = useQuery({ queryKey: ["learning", "syllabus"], queryFn: api.learningSyllabus });
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hits = words.length
    ? (data?.items ?? [])
        .filter((i) => !exclude.has(i.id))
        .filter((i) => {
          const text = `${i.title} ${i.theme ?? ""} ${i.level}`.toLowerCase();
          return words.every((w) => text.includes(w));
        })
        .slice(0, 8)
    : [];
  return (
    <div className="flex flex-col gap-1.5" style={{ marginTop: 2 }}>
      <div className="flex gap-1.5">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            e.stopPropagation();
            onClose();
          }}
          autoFocus
          placeholder="Search your syllabus: Dativ, Perfekt, Wohnen…"
          aria-label="Search syllabus topics"
          style={{ ...field, height: 38, fontSize: 15, flex: 1, width: "auto" }}
        />
        <PillButton height={34} variant="secondary" onClick={onClose}>
          Cancel
        </PillButton>
      </div>
      {isLoading && <span style={{ fontSize: 14, color: "var(--plainMuted)" }}>Loading topics…</span>}
      {words.length > 0 && !isLoading && hits.length === 0 && <span style={{ fontSize: 14, color: "var(--plainMuted)" }}>No topic matches that.</span>}
      {hits.map((i) => (
        <button
          key={i.id}
          type="button"
          disabled={busy}
          onClick={() => onPick(i.id)}
          className="flex cursor-pointer items-center gap-2 text-left"
          style={{ padding: "8px 10px", borderRadius: 10, border: "2px solid var(--line)", background: "var(--plain)", color: "var(--plainText)", fontSize: 14.5, fontWeight: 600 }}
        >
          <span className="min-w-0 flex-1">
            {i.title}
            {i.theme && <span style={{ color: "var(--plainMuted)", fontWeight: 500 }}> · {i.theme}</span>}
          </span>
          <span style={{ fontSize: 12.5, fontWeight: 700 }}>{i.level.toUpperCase()}</span>
        </button>
      ))}
    </div>
  );
}

/** "+ Add chapter / video" at the end of the list: for sources you log as you go (a video series, a podcast, a book
 * without a contents page). */
function AddUnit({ source }: { source: StudySource }) {
  const refresh = useSourceRefresh();
  const [title, setTitle] = useState<string | null>(null);
  const one = singular(source.unitLabel);
  const add = useMutation({
    mutationFn: (t: string) => api.addSourceUnit(source.id, { title: t.trim() }),
    onSuccess: () => {
      setTitle(null);
      toast.success(`${one[0]!.toUpperCase() + one.slice(1)} added — open it to note what you studied`);
      refresh();
    },
    onError,
  });
  if (title === null) {
    return (
      <PillButton height={36} variant="dashed" className="self-start" icon={<Plus size={14} weight="bold" aria-hidden="true" />} onClick={() => setTitle("")}>
        Add {one}
      </PillButton>
    );
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && title.trim()) add.mutate(title);
          if (e.key === "Escape") {
            e.stopPropagation();
            setTitle(null);
          }
        }}
        autoFocus
        maxLength={200}
        placeholder={`${one[0]!.toUpperCase() + one.slice(1)} title, e.g. "Folge 12: Beim Arzt"`}
        aria-label={`New ${one} title`}
        style={{ ...field, height: 36, fontSize: 14, flex: "1 1 180px", width: "auto" }}
      />
      <PillButton height={36} disabled={!title.trim() || add.isPending} onClick={() => add.mutate(title)}>
        Add
      </PillButton>
      <PillButton height={36} variant="secondary" onClick={() => setTitle(null)}>
        Cancel
      </PillButton>
    </div>
  );
}

// ── Add source ──

const TYPES: { k: SourceKind; type: StudySourceType; unit: StudySourceUnitLabel; provider?: string; count?: string; link: "optional" | "only" | "main" | "isbn" }[] = [
  { k: "video", type: "video", unit: "episodes", provider: "Channel / series", count: "Episodes", link: "optional" },
  { k: "audio", type: "audio", unit: "episodes", provider: "Podcast", count: "Episodes", link: "optional" },
  { k: "book", type: "book", unit: "chapters", provider: "Author / publisher", count: "Chapters", link: "isbn" },
  { k: "course", type: "course", unit: "lessons", provider: "School / platform", count: "Lessons", link: "optional" },
  { k: "article", type: "article", unit: "chapters", count: "Parts", link: "main" },
  { k: "link", type: "link", unit: "lessons", link: "only" },
];

const looksLikeUrl = (s: string) => /^https?:\/\/\S+\.\S+/i.test(s.trim());
const looksLikeIsbn = (s: string) => /^(97[89])?\d{9}[\dXx]$/.test(s.replace(/[\s-]/g, ""));

/**
 * Add a source (KNOWN_ISSUES #34): fetch before save. Pasting a link — or, for a book, a link or ISBN — looks it up
 * right away (debounced); a book's title searches as you type, a podcast's on Fetch (which also retries). A book
 * title search lists its runners-up to pick from, and a book's units are its chapters: count them, or paste the
 * table of contents for titled chapters. The preview shows what
 * was found and fills only the fields you left empty; everything stays editable, and a failed lookup says so.
 */
export function AddSourceModal({ stations, onClose }: { stations: Station[]; onClose: () => void }) {
  const refresh = useSourceRefresh();
  const [kind, setKind] = useState<SourceKind>("video");
  const [title, setTitle] = useState("");
  const [provider, setProvider] = useState("");
  const [count, setCount] = useState("");
  const [url, setUrl] = useState("");
  // null = automatic (server: auto-match.ts autoPickStation, then source-station.ts)
  const [station, setStation] = useState<string | null>(null);
  const [found, setFound] = useState<SourcePreview | null>(null);
  const [contents, setContents] = useState("");
  // a book picked from a title search's runners-up: looked up (and saved) by its ISBN from then on
  const [pickedIsbn, setPickedIsbn] = useState<string | null>(null);
  // what the last lookup filled in, so a later lookup may replace it (but never what the user typed)
  const autoFilled = useRef({ provider: "" });
  const t = TYPES.find((x) => x.k === kind)!;
  const chapters = t.k === "book" ? contentsLines(contents) : [];
  // a book's "Link or ISBN": a link is saved as the source's link, an ISBN only drives the lookup
  const bookIsbn = t.link === "isbn" ? (pickedIsbn ?? (!looksLikeUrl(url) && looksLikeIsbn(url) ? url.trim() : null)) : null;
  const link = t.link === "isbn" ? (looksLikeUrl(url) ? url.trim() : null) : url.trim() || null;

  const preview = useMutation({
    mutationFn: (v: { withTitle: boolean; auto?: boolean }) =>
      api.previewStudySource({ type: t.type, url: link, isbn: bookIsbn, title: v.withTitle ? title.trim() || null : null }),
    onSuccess: (r, v) => {
      const failed = r.outcome === "failed" || r.outcome === "manual";
      // a miss while typing a title isn't news; only a lookup the user asked for (or a pasted link) reports one
      setFound(failed && v.auto ? null : r);
      if (failed) return;
      // fill only what the user left empty (or what an earlier lookup filled)
      if (!title.trim() && r.title) setTitle(r.title);
      if (r.provider && (!provider.trim() || provider === autoFilled.current.provider)) {
        setProvider(r.provider);
        autoFilled.current.provider = r.provider;
      }
      const n = r.unitCount || r.totalUnits;
      if (!count && n) setCount(String(n));
    },
    onError: (_, v) => setFound(v.auto ? null : { type: t.type, title: null, provider: null, coverImageUrl: null, totalUnits: null, unitCount: 0, outcome: "failed" }),
  });
  // pasting or changing a link (or ISBN) fetches on its own, debounced
  const lookupKey = `${t.type}|${link ?? ""}|${bookIsbn ?? ""}`;
  useEffect(() => {
    if (!link && !bookIsbn) return;
    const id = setTimeout(() => preview.mutate({ withTitle: false }), 700);
    return () => clearTimeout(id);
  }, [lookupKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // a book title searches as you type (the server caches the answers), unless a link or ISBN already pins the book
  const bookQuery = t.k === "book" && !link && !bookIsbn ? title.trim() : "";
  useEffect(() => {
    if (bookQuery.length < 4) return;
    const id = setTimeout(() => preview.mutate({ withTitle: true, auto: true }), 900);
    return () => clearTimeout(id);
  }, [bookQuery]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setFound(null), [kind]);

  const pick = (b: BookCandidate) => {
    setTitle(b.title);
    if (b.authors.length > 0 && (!provider.trim() || provider === autoFilled.current.provider)) {
      setProvider(b.authors.join(", "));
      autoFilled.current.provider = b.authors.join(", ");
    }
    setPickedIsbn(b.isbn ?? null);
    setFound({
      type: "book",
      title: b.title,
      provider: b.authors.join(", ") || null,
      coverImageUrl: b.thumbnailUrl,
      totalUnits: null,
      unitCount: 0,
      outcome: "book",
      pageCount: b.pageCount,
      candidates: (found?.candidates ?? []).filter((c) => c !== b),
    });
  };

  const canSearchTitle = (t.type === "book" || t.type === "audio") && title.trim().length > 1;
  const add = useMutation({
    mutationFn: () =>
      api.addStudySource({
        type: t.type,
        title: title.trim(),
        url: link,
        isbn: bookIsbn,
        provider: provider.trim() || null,
        contents: chapters.length > 0 ? contents : null,
        totalUnits: chapters.length === 0 && count ? Math.max(1, Number(count)) : null,
        unitLabel: t.unit,
        stationKey: station,
        autoFetch: true,
      }),
    onSuccess: ({ source, fetch }) => {
      toast.success(`Added · ${source.title}${fetch !== "manual" && fetch !== "failed" ? " (details fetched)" : ""}`);
      refresh();
      onClose();
    },
    onError,
  });
  const save = () => {
    // a link can fill the title in by itself (the server fetches it); otherwise a title is required
    if (!title.trim() && !link) return toast.error("Give it a title first");
    add.mutate();
  };
  const foundCount = found ? found.unitCount || found.totalUnits : null;
  const foundMeta =
    found?.outcome === "book"
      ? bookMeta({ authors: found.provider ? [found.provider] : [], pageCount: found.pageCount })
      : [found?.provider, foundCount ? `${foundCount} ${t.unit}` : null].filter(Boolean).join(" · ");
  return (
    <Modal
      title="Add a source"
      tag="Library"
      subtitle="Paste a link or search a title — we'll fill in what we can find. Everything stays editable."
      bg="var(--lemon)"
      onClose={onClose}
      footer={
        <>
          <PillButton variant="secondary" style={{ minWidth: 110 }} onClick={onClose}>
            Cancel
          </PillButton>
          <PillButton className="flex-1" disabled={add.isPending} onClick={save}>
            {add.isPending ? "Adding…" : "Add source"}
          </PillButton>
        </>
      }
    >
      <div className="flex shrink-0 flex-col gap-2">
        <span style={eyebrow}>Type</span>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Source type">
          {TYPES.map((x) => {
            const on = x.k === kind;
            const Icon = SOURCE_ICON[x.k];
            return (
              <button
                key={x.k}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setKind(x.k)}
                className="flex cursor-pointer items-center justify-center gap-1.5"
                style={{ height: 44, borderRadius: 12, border: "2.5px solid var(--line)", background: on ? SOURCE_COLOR[x.k] : "var(--plain)", color: on ? "var(--onTile)" : "var(--plainText)", fontWeight: 700, fontSize: 14, boxShadow: on ? "3px 3px 0 var(--shadow)" : "none", transform: on ? "rotate(-2deg)" : "none" }}
              >
                <Icon size={18} weight="fill" aria-hidden="true" />
                {x.k[0]!.toUpperCase() + x.k.slice(1)}
              </button>
            );
          })}
        </div>
      </div>
      <label className="flex shrink-0 flex-col gap-1.5">
        <span style={eyebrow}>{t.link === "isbn" ? "Link or ISBN (optional — exact lookup)" : t.link === "optional" ? "Link (optional — fills in the details)" : "Link"}</span>
        <input
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setPickedIsbn(null);
          }}
          placeholder={t.link === "isbn" ? "ISBN, or an Open Library / Google Books / Amazon link" : "https://…"}
          type={t.link === "isbn" ? "text" : "url"}
          style={field}
        />
      </label>
      <div className="flex shrink-0 flex-col gap-1.5">
        <span style={eyebrow}>{t.link === "only" ? "Title (optional)" : "Title"}</span>
        <div className="flex gap-2">
          <input
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setPickedIsbn(null);
            }}
            onKeyDown={(e) => e.key === "Enter" && canSearchTitle && preview.mutate({ withTitle: true })}
            placeholder={t.link === "only" ? "Taken from the page if left empty" : kind === "book" ? "e.g. Menschen A2 Kursbuch" : kind === "audio" ? "e.g. Coffee Break German" : "e.g. Nicos Weg"}
            aria-label="Title"
            style={{ ...field, flex: 1, minWidth: 0 }}
          />
          {(t.type === "book" || t.type === "audio" || link || bookIsbn) && (
            <PillButton
              height={46}
              variant="secondary"
              icon={<MagnifyingGlass size={15} weight="bold" aria-hidden="true" />}
              disabled={preview.isPending || (!canSearchTitle && !link && !bookIsbn)}
              onClick={() => preview.mutate({ withTitle: canSearchTitle })}
            >
              {preview.isPending ? "Looking…" : "Fetch"}
            </PillButton>
          )}
        </div>
      </div>
      {found && (found.outcome === "failed" || found.outcome === "manual" ? (
        <div className="shrink-0" role="status" style={{ padding: "10px 12px", border: "2.5px dashed var(--line)", borderRadius: 14, fontSize: 13, fontWeight: 700 }}>
          {kind === "book" ? "Couldn't find this book — fill in the details below." : "Couldn't read that — fill in the details below."}
        </div>
      ) : (
        <div className="flex shrink-0 items-center gap-3" role="status" style={{ padding: 10, border: "2.5px solid var(--line)", borderRadius: 14, background: "var(--plain)", color: "var(--plainText)", boxShadow: "3px 3px 0 var(--shadow)" }}>
          {found.coverImageUrl ? (
            <img src={found.coverImageUrl} alt="" style={{ width: 52, height: 68, objectFit: "cover", borderRadius: 6, border: "2px solid var(--line)", flexShrink: 0 }} />
          ) : null}
          <div className="min-w-0 flex-1" style={{ lineHeight: 1.25 }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--plainMuted)" }}>Found</div>
            <div lang="de" style={{ fontSize: 14, fontWeight: 700 }}>{found.title ?? title}</div>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--plainMuted)" }}>{foundMeta || "Details filled in below"}</div>
          </div>
        </div>
      ))}
      {found?.candidates && found.candidates.length > 0 && (
        <div className="flex shrink-0 flex-col gap-1.5">
          <span style={eyebrow}>Not this one?</span>
          {found.candidates.map((b, i) => (
            <button
              key={`${b.isbn ?? b.title}-${i}`}
              type="button"
              onClick={() => pick(b)}
              className="flex cursor-pointer items-center gap-2.5 text-left"
              style={{ padding: "6px 10px", border: "2px solid var(--line)", borderRadius: 12, background: "var(--plain)", color: "var(--plainText)" }}
            >
              {b.thumbnailUrl ? (
                <img src={b.thumbnailUrl} alt="" style={{ width: 28, height: 38, objectFit: "cover", borderRadius: 4, border: "1.5px solid var(--line)", flexShrink: 0 }} />
              ) : null}
              <span className="min-w-0 flex-1" style={{ lineHeight: 1.2 }}>
                <span lang="de" className="block truncate" style={{ fontSize: 13, fontWeight: 700 }}>{b.title}</span>
                <span className="block truncate" style={{ fontSize: 11.5, fontWeight: 600, color: "var(--plainMuted)" }}>{bookMeta(b)}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      {t.provider && (
        <label className="flex shrink-0 flex-col gap-1.5">
          <span style={eyebrow}>{t.provider}</span>
          <input value={provider} onChange={(e) => setProvider(e.target.value)} style={field} />
        </label>
      )}
      {t.count && chapters.length === 0 && (
        <label className="flex shrink-0 flex-col gap-1.5">
          <span style={eyebrow}>{t.count}</span>
          <input
            value={count}
            onChange={(e) => setCount(e.target.value.replace(/\D/g, ""))}
            inputMode="numeric"
            placeholder={t.k === "book" ? "How many chapters / Lektionen?" : "How many in total?"}
            style={field}
          />
        </label>
      )}
      {t.k === "book" && (
        <label className="flex shrink-0 flex-col gap-1.5">
          <span style={eyebrow}>Contents (optional){chapters.length > 0 ? ` · ${chapters.length} chapter${chapters.length === 1 ? "" : "s"}` : ""}</span>
          <textarea
            value={contents}
            onChange={(e) => setContents(e.target.value)}
            placeholder={"Paste the table of contents, one chapter per line:\nLektion 1: Hallo!\nLektion 2: Ich bin Journalistin.\n…"}
            lang="de"
            style={area}
          />
        </label>
      )}
      <div className="flex shrink-0 flex-col gap-2">
        <span style={eyebrow}>Fuel for station</span>
        <div className="flex flex-wrap gap-1.5">
          <Chip size="sm" selected={station === null} onClick={() => setStation(null)}>
            <Sparkle size={12} weight="fill" aria-hidden="true" /> Automatic
          </Chip>
          {stations.map((s, i) => (
            <Chip key={s.key} size="sm" selected={station === s.key} onClick={() => setStation(s.key)}>
              Station {s.index}
              {i === 0 ? " · now" : ""}
            </Chip>
          ))}
        </div>
        {station === null && (
          <span style={{ fontSize: 13, fontWeight: 600 }}>Claude picks one from the title and chapters; then it follows the topics its lessons cover.</span>
        )}
      </div>
    </Modal>
  );
}
