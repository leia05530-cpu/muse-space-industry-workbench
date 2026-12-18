import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const profile = sqliteTable("profile", {
  id: integer("id").primaryKey(),
  name: text("name").notNull().default(""),
  role: text("role").notNull().default(""),
  city: text("city").notNull().default(""),
  note: text("note").notNull().default(""),
});

export const records = sqliteTable("records", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  module: text("module", { enum: ["finance", "freight", "campus", "visit", "manual"] }).notNull(),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  date: text("date").notNull().default(""),
  amount: real("amount"),
  category: text("category").notNull().default(""),
  status: text("status").notNull().default(""),
  detail: text("detail").notNull().default("{}"),
  notes: text("notes").notNull().default(""),
  isExample: integer("is_example").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
