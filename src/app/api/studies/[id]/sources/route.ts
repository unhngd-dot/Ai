import { NextResponse } from "next/server";
import { db, sourceDocs, studies } from "@/db";
import { and, eq } from "drizzle-orm";
import { uid } from "@/lib/cn";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const title =
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim().slice(0, 120)
        : "Course Notes";
    const content = typeof body.content === "string" ? body.content.trim() : "";

    if (!content) {
      return NextResponse.json({ error: "Note content is required" }, { status: 400 });
    }

    const docId = uid("src");
    const now = new Date();
    const trimmed = content.slice(0, 50000);

    await db.insert(sourceDocs).values({
      id: docId,
      studyId: id,
      title,
      content: trimmed,
      charCount: trimmed.length,
      createdAt: now,
    });

    await db.update(studies).set({ updatedAt: now }).where(eq(studies.id, id));

    return NextResponse.json({
      source: {
        id: docId,
        studyId: id,
        title,
        content: trimmed,
        charCount: trimmed.length,
        createdAt: now.toISOString(),
      },
    });
  } catch (err) {
    console.error("POST /api/studies/[id]/sources failed:", err);
    return NextResponse.json({ error: "Failed to add source note" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const url = new URL(req.url);
    const sourceId = url.searchParams.get("sourceId");
    if (!sourceId) {
      return NextResponse.json({ error: "sourceId required" }, { status: 400 });
    }

    await db
      .delete(sourceDocs)
      .where(and(eq(sourceDocs.id, sourceId), eq(sourceDocs.studyId, id)));

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/studies/[id]/sources failed:", err);
    return NextResponse.json({ error: "Failed to delete source note" }, { status: 500 });
  }
}
