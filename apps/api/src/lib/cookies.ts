import type { CookieOptions, Response } from "express";
import { env } from "../config/env.js";
import { REFRESH_TOKEN_TTL_SECONDS } from "./tokens.js";

export const REFRESH_COOKIE_NAME = "clipbox_refresh";
export const REFRESH_COOKIE_PATH = "/v1/auth";

export function refreshCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: REFRESH_COOKIE_PATH,
    maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
  };
}

export function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, refreshCookieOptions());
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    ...refreshCookieOptions(),
    maxAge: undefined,
  });
}
