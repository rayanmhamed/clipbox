import { sql, type SQL } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

export const platformTypeEnum = pgEnum("platform_type", [
  "web",
  "desktop",
  "mobile",
]);
export const itemTypeEnum = pgEnum("item_type", ["note", "link", "snippet"]);

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("idx_users_email_lower").on(sql`lower(${table.email})`),
  ]
);

export const devices = pgTable(
  "devices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    platform: platformTypeEnum("platform").notNull(),
    refreshTokenHash: text("refresh_token_hash").notNull(),
    refreshExpiresAt: timestamp("refresh_expires_at", {
      withTimezone: true,
    }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_devices_user_active")
      .on(table.userId)
      .where(sql`${table.revokedAt} IS NULL`),
  ]
);

export const items = pgTable(
  "items",
  {
    id: uuid("id").primaryKey(), // Client-generated UUID
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: itemTypeEnum("type").notNull().default("note"),
    title: text("title").notNull().default(""),
    content: text("content").notNull(),
    language: text("language"),
    sourceUrl: text("source_url"),
    isPinned: boolean("is_pinned").notNull().default(false),
    shareToken: text("share_token").unique(),
    version: integer("version").notNull().default(1),
    searchVector: tsvector("search_vector").generatedAlwaysAs(
      (): SQL =>
        sql`setweight(to_tsvector('simple', coalesce(title, '')), 'A') || setweight(to_tsvector('simple', coalesce(content, '')), 'B') || setweight(to_tsvector('simple', coalesce(source_url, '')), 'C')`
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("idx_items_sync").on(table.userId, table.updatedAt, table.id),
    index("idx_items_active_feed")
      .on(table.userId, table.isPinned.desc(), table.updatedAt.desc())
      .where(sql`${table.deletedAt} IS NULL`),
    index("idx_items_search")
      .using("gin", table.searchVector)
      .where(sql`${table.deletedAt} IS NULL`),
    index("idx_items_share_token")
      .on(table.shareToken)
      .where(sql`${table.shareToken} IS NOT NULL AND ${table.deletedAt} IS NULL`),
    check("chk_items_content_len", sql`char_length(${table.content}) <= 100000`),
    check("chk_items_version_pos", sql`${table.version} >= 1`),
    check(
      "chk_link_has_url",
      sql`${table.type} <> 'link' OR (${table.sourceUrl} IS NOT NULL AND btrim(${table.sourceUrl}) <> '')`
    ),
  ]
);

export const tags = pgTable(
  "tags",
  {
    id: uuid("id").primaryKey(), // Client-generated UUID
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("idx_tags_user_name_active")
      .on(table.userId, sql`lower(${table.name})`)
      .where(sql`${table.deletedAt} IS NULL`),
    index("idx_tags_sync").on(table.userId, table.updatedAt, table.id),
    check(
      "chk_tags_name_len",
      sql`char_length(${table.name}) BETWEEN 1 AND 32`
    ),
  ]
);

export const itemTags = pgTable(
  "item_tags",
  {
    itemId: uuid("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.itemId, table.tagId] }),
    index("idx_item_tags_tag").on(table.tagId),
  ]
);
