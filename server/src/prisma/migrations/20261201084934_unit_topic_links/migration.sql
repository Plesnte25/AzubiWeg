-- CreateEnum
CREATE TYPE "SourceUnitTopicStatus" AS ENUM ('suggested', 'confirmed', 'rejected');

-- CreateEnum
CREATE TYPE "SourceUnitTopicOrigin" AS ENUM ('ai', 'tags', 'manual');

-- AlterTable
ALTER TABLE "StudySourceUnit" ADD COLUMN     "matchedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "SourceUnitTopic" (
    "id" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "syllabusItemId" TEXT NOT NULL,
    "status" "SourceUnitTopicStatus" NOT NULL,
    "origin" "SourceUnitTopicOrigin" NOT NULL,
    "confidence" DOUBLE PRECISION,
    "reason" TEXT,
    "appliedAt" TIMESTAMP(3),
    "completedByLink" BOOLEAN NOT NULL DEFAULT false,
    "learningByLink" BOOLEAN NOT NULL DEFAULT false,
    "takenTaskId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SourceUnitTopic_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SourceUnitTopic_syllabusItemId_idx" ON "SourceUnitTopic"("syllabusItemId");

-- CreateIndex
CREATE UNIQUE INDEX "SourceUnitTopic_unitId_syllabusItemId_key" ON "SourceUnitTopic"("unitId", "syllabusItemId");

-- AddForeignKey
ALTER TABLE "SourceUnitTopic" ADD CONSTRAINT "SourceUnitTopic_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "StudySourceUnit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SourceUnitTopic" ADD CONSTRAINT "SourceUnitTopic_syllabusItemId_fkey" FOREIGN KEY ("syllabusItemId") REFERENCES "SyllabusItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
