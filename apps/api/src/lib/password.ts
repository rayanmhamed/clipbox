import { argon2, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const argon2Async = promisify(argon2);

const ARGON2_PARAMS = {
  algorithm: "argon2id" as const,
  memory: 19_456,
  passes: 2,
  parallelism: 1,
  tagLength: 32,
};

function b64encode(buf: Buffer): string {
  return buf.toString("base64url");
}

function b64decode(str: string): Buffer {
  return Buffer.from(str, "base64url");
}

export async function hashPassword(password: string): Promise<string> {
  const nonce = randomBytes(16);
  const derived = (await argon2Async(ARGON2_PARAMS.algorithm, {
    message: password,
    nonce,
    memory: ARGON2_PARAMS.memory,
    passes: ARGON2_PARAMS.passes,
    parallelism: ARGON2_PARAMS.parallelism,
    tagLength: ARGON2_PARAMS.tagLength,
  })) as Buffer;

  return [
    "$argon2id",
    "v=19",
    `m=${ARGON2_PARAMS.memory},t=${ARGON2_PARAMS.passes},p=${ARGON2_PARAMS.parallelism}`,
    b64encode(nonce),
    b64encode(Buffer.from(derived)),
  ].join("$");
}

export async function verifyPassword(
  password: string,
  encoded: string
): Promise<boolean> {
  const parts = encoded.split("$");
  // ["", "argon2id", "v=19", "m=...,t=...,p=...", "salt", "hash"]
  if (parts.length !== 6 || parts[1] !== "argon2id") return false;

  const paramPart = parts[3] ?? "";
  const params = new Map(
    paramPart.split(",").map((kv) => {
      const [k, v] = kv.split("=");
      return [k, Number(v)];
    })
  );
  const memory = params.get("m");
  const passes = params.get("t");
  const parallelism = params.get("p");
  const saltB64 = parts[4];
  const hashB64 = parts[5];
  if (!memory || !passes || !parallelism || !saltB64 || !hashB64) {
    return false;
  }

  const nonce = b64decode(saltB64);
  const expected = b64decode(hashB64);

  const derived = (await argon2Async("argon2id", {
    message: password,
    nonce,
    memory,
    passes,
    parallelism,
    tagLength: expected.length,
  })) as Buffer;

  const actual = Buffer.from(derived);
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}
