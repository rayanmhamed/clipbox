import type { Device, Item, Tag, User } from "@clipbox/shared";
import { devices, items, tags, users } from "../db/schema.js";

type UserRow = typeof users.$inferSelect;
type DeviceRow = typeof devices.$inferSelect;
type ItemRow = typeof items.$inferSelect;
type TagRow = typeof tags.$inferSelect;

export function serializeUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    createdAt: row.createdAt.toISOString(),
  };
}

export function serializeDevice(row: DeviceRow): Device {
  return {
    id: row.id,
    name: row.name,
    platform: row.platform,
    lastSeenAt: row.lastSeenAt.toISOString(),
    revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function serializeTag(row: TagRow): Tag {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  };
}

export function serializeItem(row: ItemRow, tagIds: string[]): Item {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    content: row.content,
    language: row.language ?? null,
    sourceUrl: row.sourceUrl ?? null,
    isPinned: row.isPinned,
    shareToken: row.shareToken ?? null,
    tagIds,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  };
}
