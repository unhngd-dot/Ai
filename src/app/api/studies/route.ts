import { NextResponse } from "next/server";
import { db, studies } from "@/db";
import { desc, sql } from "drizzle-orm";
import { uid } from "@/lib/cn";
import type { StudyMode } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await db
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

    return NextResponse.json({
      studies: rows.map((r) => ({
        ...r,
        mode: (r.mode === "understanding" ? "understanding" : "chat") as StudyMode,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error("GET /api/studies failed:", err);
    return NextResponse.json({ error: "Failed to list studies" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const id = uid("study");
    const now = new Date();
    const mode: StudyMode = body.mode === "understanding" ? "understanding" : "chat";
    const title = typeof body.title === "string" && body.title.trim() ? body.title.trim().slice(0, 100) : "New Study";
    const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 240) : "";

    await db.insert(studies).values({
      id,
      title,
      topic,
      mode,
      level: typeof body.level === "string" ? body.level.trim().slice(0, 120) : "",
      goal: typeof body.goal === "string" ? body.goal.trim().slice(0, 160) : "",
      pinned: false,
      createdAt: now,
      updatedAt: now,
    });

    return NextResponse.json({
      study: {
        id,
        title,
        topic,
        mode,
        level: typeof body.level === "string" ? body.level.trim().slice(0, 120) : "",
        goal: typeof body.goal === "string" ? body.goal.trim().slice(0, 160) : "",
        pinned: false,
        messageCount: 0,
        sourceCount: 0,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
    });
  } catch (err) {
    console.error("POST /api/studies failed:", err);
    return NextResponse.json({ error: "Failed to create study" }, { status: 500 });
  }
}
