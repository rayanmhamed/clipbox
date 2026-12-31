import { Router } from "express";
import { and, eq, isNull } from "drizzle-orm";
import {
  LoginRequestSchema,
  RefreshRequestSchema,
  RegisterRequestSchema,
} from "@clipbox/shared";
import { db } from "../db/index.js";
import { devices, users } from "../db/schema.js";
import { parseOrThrow } from "../lib/validate.js";
import { hashPassword, verifyPassword } from "../lib/password.js";
import {
  generateRefreshToken,
  hashRefreshToken,
  refreshTokenExpiresAt,
  signAccessToken,
} from "../lib/tokens.js";
import { serializeDevice, serializeUser } from "../lib/serializers.js";
import {
  clearRefreshCookie,
  REFRESH_COOKIE_NAME,
  setRefreshCookie,
} from "../lib/cookies.js";
import { conflict, unauthorized } from "../lib/errors.js";
import { requireAuth } from "../middleware/auth.js";

export const authRouter = Router();

function isWebPlatform(platform: string) {
  return platform === "web";
}

authRouter.post("/v1/auth/register", async (req, res, next) => {
  try {
    const body = parseOrThrow(RegisterRequestSchema, req.body);
    const passwordHash = await hashPassword(body.password);
    const refreshToken = generateRefreshToken();
    const refreshHash = hashRefreshToken(refreshToken);
    const refreshExpiresAt = refreshTokenExpiresAt();

    const result = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, body.email))
        .limit(1);
      if (existing) {
        throw conflict("An account with this email already exists");
      }

      const [user] = await tx
        .insert(users)
        .values({
          email: body.email,
          passwordHash,
        })
        .returning();
      if (!user) throw new Error("Failed to create user");

      const [device] = await tx
        .insert(devices)
        .values({
          userId: user.id,
          name: body.deviceName,
          platform: body.platform,
          refreshTokenHash: refreshHash,
          refreshExpiresAt,
          lastSeenAt: new Date(),
        })
        .returning();
      if (!device) throw new Error("Failed to create device");

      return { user, device };
    });

    const accessToken = await signAccessToken({
      sub: result.user.id,
      did: result.device.id,
    });

    if (isWebPlatform(body.platform)) {
      setRefreshCookie(res, refreshToken);
    }

    res.status(201).json({
      user: serializeUser(result.user),
      device: serializeDevice(result.device),
      accessToken,
      ...(isWebPlatform(body.platform) ? {} : { refreshToken }),
    });
  } catch (err) {
    // Unique index race safety (lower(email))
    const pgCode = (err as { code?: string } | null)?.code;
    if (pgCode === "23505") {
      next(conflict("An account with this email already exists"));
      return;
    }
    next(err);
  }
});

authRouter.post("/v1/auth/login", async (req, res, next) => {
  try {
    const body = parseOrThrow(LoginRequestSchema, req.body);

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, body.email))
      .limit(1);

    // Avoid user enumeration timing differences as much as practical.
    const passwordOk = user
      ? await verifyPassword(body.password, user.passwordHash)
      : await verifyPassword(
          body.password,
          "$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
        );
    if (!user || !passwordOk) {
      throw unauthorized("Invalid email or password");
    }

    const refreshToken = generateRefreshToken();
    const refreshHash = hashRefreshToken(refreshToken);
    const refreshExpiresAt = refreshTokenExpiresAt();

    const [device] = await db
      .insert(devices)
      .values({
        userId: user.id,
        name: body.deviceName,
        platform: body.platform,
        refreshTokenHash: refreshHash,
        refreshExpiresAt,
        lastSeenAt: new Date(),
      })
      .returning();
    if (!device) throw new Error("Failed to create device");

    const accessToken = await signAccessToken({
      sub: user.id,
      did: device.id,
    });

    if (isWebPlatform(body.platform)) {
      setRefreshCookie(res, refreshToken);
    }

    res.status(200).json({
      user: serializeUser(user),
      device: serializeDevice(device),
      accessToken,
      ...(isWebPlatform(body.platform) ? {} : { refreshToken }),
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/v1/auth/refresh", async (req, res, next) => {
  try {
    const body = parseOrThrow(RefreshRequestSchema, req.body ?? {});
    const cookieToken = (req.cookies as Record<string, unknown> | undefined)?.[
      REFRESH_COOKIE_NAME
    ];
    const refreshToken =
      (typeof cookieToken === "string" && cookieToken) || body.refreshToken;

    if (!refreshToken) {
      throw unauthorized("Missing refresh token");
    }

    const refreshHash = hashRefreshToken(refreshToken);
    const now = new Date();

    const rotated = await db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(devices)
        .where(
          and(
            eq(devices.refreshTokenHash, refreshHash),
            isNull(devices.revokedAt)
          )
        )
        .limit(1);

      if (!row) return null;
      if (row.refreshExpiresAt.getTime() <= now.getTime()) return null;

      const nextRefreshToken = generateRefreshToken();
      const nextHash = hashRefreshToken(nextRefreshToken);
      const nextExpiresAt = refreshTokenExpiresAt(now);

      const [updated] = await tx
        .update(devices)
        .set({
          refreshTokenHash: nextHash,
          refreshExpiresAt: nextExpiresAt,
          lastSeenAt: now,
        })
        .where(
          and(
            eq(devices.id, row.id),
            eq(devices.refreshTokenHash, refreshHash),
            isNull(devices.revokedAt)
          )
        )
        .returning();

      if (!updated) return null;
      return { device: updated, nextRefreshToken };
    });

    if (!rotated) {
      clearRefreshCookie(res);
      throw unauthorized("Refresh token is invalid or expired");
    }

    const accessToken = await signAccessToken({
      sub: rotated.device.userId,
      did: rotated.device.id,
    });

    const isWeb = rotated.device.platform === "web";
    if (isWeb) {
      setRefreshCookie(res, rotated.nextRefreshToken);
    }

    res.status(200).json({
      accessToken,
      device: serializeDevice(rotated.device),
      ...(isWeb ? {} : { refreshToken: rotated.nextRefreshToken }),
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/v1/auth/logout", requireAuth, async (req, res, next) => {
  try {
    const auth = req.auth;
    if (!auth) throw unauthorized();

    await db
      .update(devices)
      .set({ revokedAt: new Date() })
      .where(and(eq(devices.id, auth.did), eq(devices.userId, auth.sub)));

    clearRefreshCookie(res);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});
