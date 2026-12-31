import { Router } from "express";
import { sql } from "drizzle-orm";
import { db } from "../db/index.js";

export const healthRouter = Router();

healthRouter.get("/healthz", async (_req, res) => {
  try {
    await db.execute(sql`select 1`);
    res.status(200).json({ ok: true });
  } catch {
    res.status(503).json({ ok: false });
  }
});
