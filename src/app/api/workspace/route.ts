import { NextResponse } from "next/server";
import { db, studies, memoryItems } from "@/db";
import { desc, sql } from "drizzle-orm";
import { ensureWorkspaceSeeded } from "@/lib/seed";
import { buildMaskedSettings } from "@/lib/serverSettings";
import type { MemoryKind, StudyMode } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureWorkspaceSeeded();

    const settings = await buildMaskedSettings();

    const studyRows = await db
      .select({
        id: studies.id,
        title: studies.title,
        topic: studies.topic,
        mode: studies.mode,
        level: studies.level,
        goal: studies.goal,
        pinned: studies.pinned,
        createdAt: studies.createdAt,
        updatedAt: studies.updatedAt,
        messageCount: sql<number>`(select count(*)::int from messages where messages.study_id = ${studies.id})`,
        sourceCount: sql<number>`(select count(*)::int from source_docs where source_docs.study_id = ${studies.id})`,
      })
      .from(studies)
      .orderBy(desc(studies.pinned), desc(studies.updatedAt));

    const memRows = await db
      .select()
      .from(memoryItems)
      .orderBy(desc(memoryItems.createdAt))
      .limit(60);

    return NextResponse.json({
      settings,
      studies: studyRows.map((s) => ({
        ...s,
        mode: (s.mode === "understanding" ? "understanding" : "chat") as StudyMode,
        createdAt: s.createdAt.toISOString(),
        updatedAt: s.updatedAt.toISOString(),
      })),
      memory: memRows.map((m) => ({
        id: m.id,
        studyId: m.studyId,
        kind: m.kind as MemoryKind,
        text: m.text,
        source: m.source as "student" | "tutor" | "auto",
        settled: m.settled,
        reviews: m.reviews,
        nextReviewAt: m.nextReviewAt.toISOString(),
        createdAt: m.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error("GET /api/workspace failed:", err);
    return NextResponse.json({ error: "Failed to load workspace" }, { status: 500 });
  }
}
