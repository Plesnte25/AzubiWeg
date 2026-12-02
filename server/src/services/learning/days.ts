import type { Prisma } from "@prisma/client";
import { prisma } from "../../db.js";

/** Ticket day helpers shared by routes/roadmap.ts and services/learning/unit-topics.ts. */

type Db = Prisma.TransactionClient | typeof prisma;

/** Whole days from the roadmap start to `date` (both @db.Date UTC midnights). */
export const dayOffsetOf = (startedAt: Date, date: Date) => Math.round((date.getTime() - startedAt.getTime()) / 86_400_000);

/** The log row for a date, created on first use — days only exist once something is taken or added on them. */
export async function dayFor(db: Db, userId: string, startedAt: Date, date: Date) {
  const dayOffset = dayOffsetOf(startedAt, date);
  return db.roadmapDay.upsert({
    where: { userId_dayOffset: { userId, dayOffset } },
    create: { userId, dayOffset, date },
    update: {},
  });
}

/** Serializes ticket writes per user, so two tabs refreshing Today can't take the same topic twice. */
export async function lockUser(tx: Prisma.TransactionClient, userId: string) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))::text`;
}

export async function nextSortOrder(db: Db, dayId: string) {
  const max = await db.roadmapTask.aggregate({ where: { dayId }, _max: { sortOrder: true } });
  return (max._max.sortOrder ?? -1) + 1;
}
