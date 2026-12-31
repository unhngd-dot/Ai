import { NextResponse } from "next/server";
import { db, memoryItems } from "@/db";
import { eq } from "drizzle-orm";
import { uid } from "@/lib/cn";
import type { MemoryKind } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const text = typeof body.text === "string" ? body.text.trim().slice(0, 360) : "";
    if (!text) {
      return NextResponse.json({ error: "Memory text required" }, { status: 400 });
    }

    const kind = (body.kind ?? "known") as MemoryKind;
    const studyId = typeof body.studyId === "string" && body.studyId ? body.studyId : null;
    const id = uid("mem");
    const now = new Date();

    await db.insert(memoryItems).values({
      id,
      studyId,
      kind,
      text,
      source: body.source === "tutor" ? "tutor" : "student",
      settled: kind === "known",
      reviews: 0,
      nextReviewAt: now,
      createdAt: now,
    });

    return NextResponse.json({
      item: {
        id,
        studyId,
        kind,
        text,
        source: body.source === "tutor" ? "tutor" : "student",
        settled: kind === "known",
        reviews: 0,
        nextReviewAt: now.toISOString(),
        createdAt: now.toISOString(),
      },
    });
  } catch (err) {
    console.error("POST /api/memory failed:", err);
    return NextResponse.json({ error: "Failed to save memory item" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const id = typeof body.id === "string" ? body.id : "";
    if (!id) {
      return NextResponse.json({ error: "Memory id required" }, { status: 400 });
    }

    const rows = await db.select().from(memoryItems).where(eq(memoryItems.id, id)).limit(1);
    const current = rows[0];
    if (!current) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const settled = typeof body.settled === "boolean" ? body.settled : current.settled;
    const reviews = body.markReviewed ? current.reviews + 1 : current.reviews;
    const daysOut = settled ? Math.min(30, Math.pow(2, reviews + 1)) : 1;
    const nextReviewAt = body.markReviewed
      ? new Date(Date.now() + daysOut * 86400 * 1000)
      : current.nextReviewAt;

    await db
      .update(memoryItems)
      .set({
        settled,
        reviews,
        nextReviewAt,
        kind: typeof body.kind === "string" ? body.kind : current.kind,
        text: typeof body.text === "string" && body.text.trim() ? body.text.trim() : current.text,
      })
      .where(eq(memoryItems.id, id));

    return NextResponse.json({
      item: {
        id: current.id,
        studyId: current.studyId,
        kind: (typeof body.kind === "string" ? body.kind : current.kind) as MemoryKind,
        text: typeof body.text === "string" && body.text.trim() ? body.text.trim() : current.text,
        source: current.source as "student" | "tutor" | "auto",
        settled,
        reviews,
        nextReviewAt: nextReviewAt.toISOString(),
        createdAt: current.createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("PATCH /api/memory failed:", err);
    return NextResponse.json({ error: "Failed to update memory item" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "id required" }, { status: 400 });
    }
    await db.delete(memoryItems).where(eq(memoryItems.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/memory failed:", err);
    return NextResponse.json({ error: "Failed to delete memory item" }, { status: 500 });
  }
}
