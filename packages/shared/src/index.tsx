import { z } from "zod";

export const ItemTypeSchema = z.enum(["note", "link", "snippet"]);
export type ItemType = z.infer<typeof ItemTypeSchema>;
