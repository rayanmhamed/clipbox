import { Router } from "express";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "../db/index.js";
import { devices } from "../db/schema.js";
import { notFound, unauthorized } from "../lib/errors.js";
import { serializeDevice } from "../lib/serializers.js";
import { requireAuth } from "../middleware/auth.js";

export const devicesRouter = Router();

devicesRouter.use(requireAuth);

devicesRouter.get("/v1/devices", async (req, res, next) => {
  try {
    const auth = req.auth;
    if (!auth) throw unauthorized();

    const rows = await db
      .select()
      .from(devices)
      .where(eq(devices.userId, auth.sub))
      .orderBy(desc(devices.lastSeenAt));

    res.json({ devices: rows.map(serializeDevice) });
  } catch (err) {
    next(err);
  }
});

devicesRouter.delete("/v1/devices/:id", async (req, res, next) => {
  try {
    const auth = req.auth;
    if (!auth) throw unauthorized();
    const id = req.params.id;

    const [updated] = await db
      .update(devices)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(devices.id, id),
          eq(devices.userId, auth.sub),
          isNull(devices.revokedAt)
        )
      )
      .returning({ id: devices.id });

    if (!updated) throw notFound("Device not found");

    // TODO: emit `device.revoked` SSE event when event hub is added.
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});
