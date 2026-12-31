import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  jsonb,
} from "drizzle-orm/pg-core";

export interface AttachmentMeta {
  id: string;
  name: string;
  mime: string;
  dataUrl?: string;
  textExcerpt?: string;
  size: number;
}

export interface MessageStats {
  ms: number;
  tokens: number;
  mode?: "chat" | "understanding";
  provider?: string;
}

export interface FetchedModelMeta {
  id: string;
  label: string;
}

export const studies = pgTable("studies", {
  id: text("id").primaryKey(),
  title: text("title").notNull().default("New Study"),
  topic: text("topic").notNull().default(""),
  mode: text("mode").notNull().default("chat"), // "chat" | "understanding"
  level: text("level").notNull().default(""),
  goal: text("goal").notNull().default(""),
  pinned: boolean("pinned").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const messages = pgTable("messages", {
  id: text("id").primaryKey(),
  studyId: text("study_id")
    .notNull()
    .references(() => studies.id, { onDelete: "cascade" }),
  role: text("role").notNull(), // "user" | "assistant" | "system"
  content: text("content").notNull(),
  model: text("model").notNull().default("gemini-2.5-flash"),
  attachments: jsonb("attachments").$type<AttachmentMeta[]>().notNull().default([]),
  stats: jsonb("stats").$type<MessageStats | null>().default(null),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const memoryItems = pgTable("memory_items", {
  id: text("id").primaryKey(),
  studyId: text("study_id").references(() => studies.id, { onDelete: "cascade" }),
  kind: text("kind").notNull().default("known"), // "known" | "gap" | "misconception" | "preference" | "goal" | "term"
  text: text("text").notNull(),
  source: text("source").notNull().default("student"), // "student" | "tutor" | "auto"
  settled: boolean("settled").notNull().default(false),
  reviews: integer("reviews").notNull().default(0),
  nextReviewAt: timestamp("next_review_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sourceDocs = pgTable("source_docs", {
  id: text("id").primaryKey(),
  studyId: text("study_id")
    .notNull()
    .references(() => studies.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  content: text("content").notNull(),
  charCount: integer("char_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const appSettings = pgTable("app_settings", {
  id: text("id").primaryKey().default("default"),
  displayName: text("display_name").notNull().default(""),
  theme: text("theme").notNull().default("doraemon-sky"),
  providerId: text("provider_id").notNull().default("gemini"),
  modelId: text("model_id").notNull().default("gemini-2.5-flash"),
  companionEnabled: boolean("companion_enabled").notNull().default(true),
  customBaseUrl: text("custom_base_url").notNull().default(""),
  providerKeys: jsonb("provider_keys").$type<Record<string, string>>().notNull().default({}),
  fetchedModels: jsonb("fetched_models")
    .$type<Record<string, FetchedModelMeta[]>>()
    .notNull()
    .default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type StudyRow = typeof studies.$inferSelect;
export type MessageRow = typeof messages.$inferSelect;
export type MemoryItemRow = typeof memoryItems.$inferSelect;
export type SourceDocRow = typeof sourceDocs.$inferSelect;
export type AppSettingsRow = typeof appSettings.$inferSelect;
