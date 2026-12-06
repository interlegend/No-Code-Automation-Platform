/**
 * Worker Password Module - Cloudflare Workers compatible
 * Uses Web Crypto API (available with nodejs_compat)
 */
import crypto from "node:crypto";
import { promisify } from "node:util";

const SALT_BYTES = 16;
const KEY_LENGTH = 64;

const scryptAsync = promisify(crypto.scrypt);

export async function hashPassword(password) {
  if (typeof password !== "string" || password.length === 0) {
    throw new Error("Password is required");
  }
  const salt = crypto.randomBytes(SALT_BYTES).toString("hex");
  const derivedKey = await scryptAsync(password, salt, KEY_LENGTH);
  return `${salt}:${derivedKey.toString("hex")}`;
}

export async function verifyPassword(password, storedHash) {
  if (
    typeof password !== "string" ||
    typeof storedHash !== "string" ||
    !storedHash.includes(":")
  ) {
    return false;
  }

  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex || keyHex.length !== KEY_LENGTH * 2) {
    return false;
  }

  let expectedBuffer;
  try {
    expectedBuffer = Buffer.from(keyHex, "hex");
  } catch {
    return false;
  }

  if (expectedBuffer.length !== KEY_LENGTH) {
    return false;
  }

  const derivedBuffer = await scryptAsync(password, salt, KEY_LENGTH);
  return crypto.timingSafeEqual(derivedBuffer, expectedBuffer);
}