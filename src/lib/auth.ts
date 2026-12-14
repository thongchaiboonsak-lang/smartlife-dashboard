import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { findUserById, getSetting } from "./db";
import type { User } from "./types";

export const SESSION_COOKIE_NAME = "smartlife_session";

function getJwtSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET || getSetting("jwt_secret") || "smartlife-fallback-secret-key";
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(user: User): Promise<string> {
  return new SignJWT({
    sub: String(user.id),
    username: user.username,
    role: user.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecretKey());
}

export async function verifySessionToken(token: string): Promise<User | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretKey());
    if (!payload.sub) return null;
    const userId = Number(payload.sub);
    if (!Number.isFinite(userId)) return null;
    return findUserById(userId);
  } catch {
    return null;
  }
}

export async function getCurrentUser(): Promise<User | null> {
  try {
    const headerStore = await headers();
    const authHeader = headerStore.get("authorization");
    if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
      const bearerToken = authHeader.slice(7).trim();
      if (bearerToken) {
        const userFromBearer = await verifySessionToken(bearerToken);
        if (userFromBearer) return userFromBearer;
      }
    }
  } catch {
    // ignore header read errors
  }

  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;
    return verifySessionToken(token);
  } catch {
    return null;
  }
}

export function verifyPassword(plain: string, hash: string): boolean {
  return bcrypt.compareSync(plain, hash);
}
