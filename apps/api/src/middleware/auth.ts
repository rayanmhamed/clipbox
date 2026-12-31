import type { NextFunction, Request, Response } from "express";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "../db/index.js";
import { devices } from "../db/schema.js";
import { unauthorized } from "../lib/errors.js";
import { verifyAccessToken } from "../lib/tokens.js";

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const header = req.header("authorization");
    if (!header?.startsWith("Bearer ")) {
      throw unauthorized("Missing bearer token");
    }
    const token = header.slice("Bearer ".length).trim();
    if (!token) throw unauthorized("Missing bearer token");

    const payload = await verifyAccessToken(token);

    // Ensure the device still exists and is not revoked.
    const [device] = await db
      .select({ id: devices.id })
      .from(devices)
      .where(
        and(
          eq(devices.id, payload.did),
          eq(devices.userId, payload.sub),
          isNull(devices.revokedAt)
        )
      )
      .limit(1);

    if (!device) {
      throw unauthorized("Session is no longer valid");
    }

    req.auth = payload;
    next();
  } catch (err) {
    if (err instanceof Error && err.name === "JWTExpired") {
      next(unauthorized("Access token expired"));
      return;
    }
    if (err instanceof Error && (err.name === "JWTInvalid" || err.name === "JWSInvalid")) {
      next(unauthorized("Invalid access token"));
      return;
    }
    next(err);
  }
}
