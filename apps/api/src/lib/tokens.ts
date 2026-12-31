import { createHash, randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { env } from "../config/env.js";

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
export const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
export const SSE_TICKET_TTL_SECONDS = 30;

const accessSecret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);

export type AccessTokenPayload = {
  sub: string; // userId
  did: string; // deviceId
};

export async function signAccessToken(payload: AccessTokenPayload): Promise<string> {
  return new SignJWT({ did: payload.did })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(accessSecret);
}

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload> {
  const { payload } = await jwtVerify(token, accessSecret, {
    algorithms: ["HS256"],
  });
  const sub = payload.sub;
  const did = payload.did;
  if (typeof sub !== "string" || typeof did !== "string") {
    throw new Error("Invalid access token payload");
  }
  return { sub, did };
}

export function generateRefreshToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function refreshTokenExpiresAt(now = new Date()): Date {
  return new Date(now.getTime() + REFRESH_TOKEN_TTL_SECONDS * 1000);
}

export function generateShareToken(): string {
  return randomBytes(24).toString("base64url");
}

export function generateSseTicket(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSseTicket(ticket: string): string {
  return createHash("sha256").update(ticket).digest("hex");
}
