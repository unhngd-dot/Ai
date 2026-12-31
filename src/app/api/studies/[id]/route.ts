import { NextResponse } from "next/server";
import { db, studies, messages, sourceDocs, memoryItems } from "@/db";
import { asc, desc, eq } from "drizzle-orm";
import type { MemoryKind, StudyMode } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;

    const studyRows = await db
      .select()
      .from(studies)
      .where(eq(studies.id, id))
      .limit(1);

    const study = studyRows[0];
    if (!study) {
      return NextResponse.json({ error: "Study not found" }, { status: 404 });
    }

    const [msgRows, srcRows, memRows] = await Promise.all([
      db.select().from(messages).where(eq(messages.studyId, id)).orderBy(asc(messages.createdAt)),
      db.select().from(sourceDocs).where(eq(sourceDocs.studyId, id)).orderBy(desc(sourceDocs.createdAt)),
      db.select().from(memoryItems).where(eq(memoryItems.studyId, id)).orderBy(desc(memoryItems.createdAt)),
    ]);

    return NextResponse.json({
      study: {
        id: study.id,
        title: study.title,
        topic: study.topic,
        mode: (study.mode === "understanding" ? "understanding" : "chat") as StudyMode,
        level: study.level,
        goal: study.goal,
        pinned: study.pinned,
        messageCount: msgRows.length,
        sourceCount: srcRows.length,
        createdAt: study.createdAt.toISOString(),
        updatedAt: study.updatedAt.toISOString(),
        messages: msgRows.map((m) => ({
          id: m.id,
          studyId: m.studyId,
          role: m.role as "user" | "assistant" | "system",
          content: m.content,
          model: m.model,
          attachments: m.attachments ?? [],
          stats: m.stats ?? null,
          createdAt: m.createdAt.toISOString(),
        })),
        sources: srcRows.map((s) => ({
          id: s.id,
          studyId: s.studyId,
          title: s.title,
          content: s.content,
          charCount: s.charCount,
          createdAt: s.createdAt.toISOString(),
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
      },
    });
  } catch (err) {
    console.error("GET /api/studies/[id] failed:", err);
    return NextResponse.json({ error: "Failed to load study" }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();

    if (typeof body.deleteMessageId === "string") {
      await db.delete(messages).where(eq(messages.id, body.deleteMessageId));
      return NextResponse.json({ ok: true });
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof body.title === "string" && body.title.trim()) {
      updates.title = body.title.trim().slice(0, 100);
    }
    if (typeof body.mode === "string") {
      updates.mode = body.mode === "understanding" ? "understanding" : "chat";
    }
    if (typeof body.pinned === "boolean") {
      updates.pinned = body.pinned;
    }
    if (typeof body.level === "string") {
      updates.level = body.level.trim().slice(0, 120);
    }
    if (typeof body.goal === "string") {
      updates.goal = body.goal.trim().slice(0, 160);
    }

    await db.update(studies).set(updates).where(eq(studies.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("PATCH /api/studies/[id] failed:", err);
    return NextResponse.json({ error: "Failed to update study" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await db.delete(studies).where(eq(studies.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/studies/[id] failed:", err);
    return NextResponse.json({ error: "Failed to delete study" }, { status: 500 });
  }
}
