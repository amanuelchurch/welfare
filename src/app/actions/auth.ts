"use server";

import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import {
  endSession,
  hashPassword,
  hasAnyUser,
  requireUser,
  startSession,
  verifyPassword,
} from "@/lib/auth";
import { saveSetting } from "@/lib/settings";
import { str } from "@/lib/format";

export async function setup(form: FormData) {
  if (await hasAnyUser()) redirect("/login");
  const churchName = str(form, "churchName");
  const username = str(form, "username").toLowerCase();
  const password = str(form, "password");
  if (!username || password.length < 6) {
    redirect("/setup?error=" + encodeURIComponent("Choose a username and a password of at least 6 characters."));
  }
  if (churchName) await saveSetting("churchName", churchName);
  const [user] = await sql<{ id: number }[]>`
    INSERT INTO users (username, password_hash) VALUES (${username}, ${hashPassword(password)}) RETURNING id`;
  await startSession(user.id);
  redirect("/");
}

export async function login(form: FormData) {
  const username = str(form, "username").toLowerCase();
  const password = str(form, "password");
  const [user] = await sql<{ id: number; password_hash: string }[]>`
    SELECT id, password_hash FROM users WHERE username = ${username}`;
  if (!user || !verifyPassword(password, user.password_hash)) {
    redirect("/login?error=" + encodeURIComponent("Wrong username or password."));
  }
  await startSession(user.id, form.get("remember") === "on");
  redirect("/");
}

export async function logout() {
  await endSession();
  redirect("/login");
}

export async function addAdmin(form: FormData) {
  await requireUser();
  const username = str(form, "username").toLowerCase();
  const password = str(form, "password");
  const back = (msg: string) => redirect("/settings?error=" + encodeURIComponent(msg));
  if (!username || password.length < 6) back("Username and a password of at least 6 characters are required.");
  if ((await sql`SELECT 1 FROM users WHERE username = ${username}`).length) back("That username already exists.");
  await sql`INSERT INTO users (username, password_hash) VALUES (${username}, ${hashPassword(password)})`;
  redirect("/settings?saved=Admin+added");
}

export async function changePassword(form: FormData) {
  const user = await requireUser();
  const current = str(form, "current");
  const next = str(form, "next");
  const [row] = await sql<{ password_hash: string }[]>`SELECT password_hash FROM users WHERE id = ${user.id}`;
  if (!verifyPassword(current, row.password_hash)) {
    redirect("/settings?error=" + encodeURIComponent("Current password is wrong."));
  }
  if (next.length < 6) {
    redirect("/settings?error=" + encodeURIComponent("New password must be at least 6 characters."));
  }
  await sql`UPDATE users SET password_hash = ${hashPassword(next)} WHERE id = ${user.id}`;
  redirect("/settings?saved=Password+changed");
}
