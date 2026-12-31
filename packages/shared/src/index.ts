import { z } from "zod";

// ── Primitives & Constants ───────────────────────────────────────────────────

export const NIL_UUID = "00000000-0000-0000-0000-000000000000" as const;
export const EPOCH_ISO = "1970-01-01T00:00:00.000Z" as const;

export const UuidSchema = z.uuid();
export const SyncCursorIdSchema = z.union([UuidSchema, z.literal(NIL_UUID)]);
export const IsoDateSchema = z.iso.datetime();

export const EmailSchema = z.string().trim().toLowerCase().pipe(z.email());
export const PasswordSchema = z.string().min(8).max(128);

export const HttpUrlSchema = z
  .url()
  .max(2048)
  .refine(
    (val) => {
      try {
        const protocol = new URL(val).protocol;
        return protocol === "http:" || protocol === "https:";
      } catch {
        return false;
      }
    },
    "URL must use http or https"
  );

export const PlatformTypeSchema = z.enum(["web", "desktop", "mobile"]);
export type PlatformType = z.infer<typeof PlatformTypeSchema>;

export const ItemTypeSchema = z.enum(["note", "link", "snippet"]);
export type ItemType = z.infer<typeof ItemTypeSchema>;

// ── Standard Error Envelope ──────────────────────────────────────────────────

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

// ── Auth & Devices ───────────────────────────────────────────────────────────

export const UserSchema = z.object({
  id: UuidSchema,
  email: EmailSchema,
  createdAt: IsoDateSchema,
});
export type User = z.infer<typeof UserSchema>;

export const DeviceSchema = z.object({
  id: UuidSchema,
  name: z.string().min(1).max(100),
  platform: PlatformTypeSchema,
  lastSeenAt: IsoDateSchema,
  revokedAt: IsoDateSchema.nullable(),
  createdAt: IsoDateSchema,
});
export type Device = z.infer<typeof DeviceSchema>;

export const RegisterRequestSchema = z.object({
  email: EmailSchema,
  password: PasswordSchema,
  deviceName: z.string().trim().min(1).max(100),
  platform: PlatformTypeSchema,
});
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z.object({
  email: EmailSchema,
  password: z.string().min(1).max(128),
  deviceName: z.string().trim().min(1).max(100),
  platform: PlatformTypeSchema,
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const RefreshRequestSchema = z.object({
  // Optional on web (delivered via HttpOnly cookie); required on desktop/mobile
  refreshToken: z.string().min(1).optional(),
});
export type RefreshRequest = z.infer<typeof RefreshRequestSchema>;

export const AuthResponseSchema = z.object({
  user: UserSchema,
  device: DeviceSchema,
  accessToken: z.string(),
  refreshToken: z.string().optional(),
});
export type AuthResponse = z.infer<typeof AuthResponseSchema>;

// ── Tags ─────────────────────────────────────────────────────────────────────

export const TagSchema = z.object({
  id: UuidSchema,
  name: z.string().min(1).max(32),
  createdAt: IsoDateSchema,
  updatedAt: IsoDateSchema,
  deletedAt: IsoDateSchema.nullable(),
});
export type Tag = z.infer<typeof TagSchema>;

export const CreateTagRequestSchema = z.object({
  id: UuidSchema,
  name: z.string().trim().min(1).max(32),
});
export type CreateTagRequest = z.infer<typeof CreateTagRequestSchema>;

export const UpdateTagRequestSchema = z.object({
  name: z.string().trim().min(1).max(32),
});
export type UpdateTagRequest = z.infer<typeof UpdateTagRequestSchema>;

// ── Items & Public Sharing ───────────────────────────────────────────────────

export const ItemSchema = z.object({
  id: UuidSchema,
  type: ItemTypeSchema,
  title: z.string(),
  content: z.string(),
  language: z.string().nullable(),
  sourceUrl: z.string().nullable(),
  isPinned: z.boolean(),
  shareToken: z.string().nullable(),
  tagIds: z.array(UuidSchema),
  version: z.number().int().min(1),
  createdAt: IsoDateSchema,
  updatedAt: IsoDateSchema,
  deletedAt: IsoDateSchema.nullable(),
});
export type Item = z.infer<typeof ItemSchema>;

export const CreateItemRequestSchema = z
  .object({
    id: UuidSchema,
    type: ItemTypeSchema.default("note"),
    title: z.string().max(300).default(""),
    content: z.string().max(100_000),
    language: z.string().trim().min(1).max(32).nullable().optional(),
    sourceUrl: HttpUrlSchema.nullable().optional(),
    isPinned: z.boolean().default(false),
    tagIds: z.array(UuidSchema).max(50).default([]),
  })
  .superRefine((data, ctx) => {
    if (data.type === "link" && !data.sourceUrl) {
      ctx.addIssue({
        code: "custom",
        path: ["sourceUrl"],
        message: "Link items require a valid http or https sourceUrl",
      });
    }
  });
export type CreateItemRequest = z.infer<typeof CreateItemRequestSchema>;

// NOTE: In the PATCH handler, also validate the merged (existing + patch)
// type/sourceUrl so switching a note to "link" without a URL returns 400.
export const UpdateItemRequestSchema = z.object({
  expectedVersion: z.number().int().min(1),
  type: ItemTypeSchema.optional(),
  title: z.string().max(300).optional(),
  content: z.string().max(100_000).optional(),
  language: z.string().trim().min(1).max(32).nullable().optional(),
  sourceUrl: HttpUrlSchema.nullable().optional(),
  isPinned: z.boolean().optional(),
  tagIds: z.array(UuidSchema).max(50).optional(),
});
export type UpdateItemRequest = z.infer<typeof UpdateItemRequestSchema>;

export const ListItemsQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  tag: UuidSchema.optional(),
  type: ItemTypeSchema.optional(),
  pinned: z.enum(["true", "false"]).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
export type ListItemsQuery = z.infer<typeof ListItemsQuerySchema>;

export const PublicSharedItemSchema = z.object({
  type: ItemTypeSchema,
  title: z.string(),
  content: z.string(),
  language: z.string().nullable(),
  sourceUrl: z.string().nullable(),
  updatedAt: IsoDateSchema,
});
export type PublicSharedItem = z.infer<typeof PublicSharedItemSchema>;

export const ShareResponseSchema = z.object({
  shareToken: z.string(),
  shareUrl: HttpUrlSchema,
});
export type ShareResponse = z.infer<typeof ShareResponseSchema>;

// ── Delta Sync ───────────────────────────────────────────────────────────────

export const SyncCursorSchema = z.object({
  ts: IsoDateSchema,
  id: SyncCursorIdSchema,
});
export type SyncCursor = z.infer<typeof SyncCursorSchema>;

export const SyncQuerySchema = z.object({
  itemsSinceTs: IsoDateSchema.default(EPOCH_ISO),
  itemsSinceId: SyncCursorIdSchema.default(NIL_UUID),
  tagsSinceTs: IsoDateSchema.default(EPOCH_ISO),
  tagsSinceId: SyncCursorIdSchema.default(NIL_UUID),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});
export type SyncQuery = z.infer<typeof SyncQuerySchema>;

export const SyncResponseSchema = z.object({
  items: z.array(ItemSchema),
  tags: z.array(TagSchema),
  nextCursors: z.object({
    items: SyncCursorSchema,
    tags: SyncCursorSchema,
  }),
  hasMore: z.boolean(),
});
export type SyncResponse = z.infer<typeof SyncResponseSchema>;
