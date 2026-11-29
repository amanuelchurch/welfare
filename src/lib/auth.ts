import "server-only";
import crypto from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "./db";

const COOKIE = "welfare_session";
const SESSION_DAYS = 14;

export type User = { id: number; username: string };

export function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  const candidate = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(candidate, Buffer.from(hash, "hex"));
}

export async function hasAnyUser() {
  return (await sql`SELECT 1 FROM users LIMIT 1`).length > 0;
}

/**
 * Signs the admin in. With `remember`, the session lasts SESSION_DAYS; without it, the cookie ends
 * when the browser closes (and the server forgets it after a day at most).
 */
export async function startSession(userId: number, remember = true) {
  const token = crypto.randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + (remember ? SESSION_DAYS : 1) * 86400_000);
  await sql`DELETE FROM sessions WHERE expires_at < now()`;
  await sql`INSERT INTO sessions (token, user_id, expires_at) VALUES (${token}, ${userId}, ${expires})`;
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    ...(remember && { expires }),
    path: "/",
  });
}

export async function endSession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) await sql`DELETE FROM sessions WHERE token = ${token}`;
  store.delete(COOKIE);
}

/** The signed-in admin; looked up once per request. */
export const getUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [row] = await sql<User[]>`
    SELECT u.id, u.username FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token = ${token} AND s.expires_at > now()`;
  return row ?? null;
});

/** Use at the top of every protected page and server action. */
export async function requireUser(): Promise<User> {
  const user = await getUser();
  if (!user) redirect((await hasAnyUser()) ? "/login" : "/setup");
  return user;
}
