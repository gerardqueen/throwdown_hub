import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "./db";

export const SESSION_COOKIE = "th_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

// AUTH_SECRET from the environment if set; otherwise a random secret generated once and kept in the DB.
let cachedSecret: Uint8Array | null = null;
async function secret() {
  if (cachedSecret) return cachedSecret;
  let s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) {
    const fresh = randomBytes(32).toString("base64url");
    await db.insert(schema.appSettings).values({ key: "auth_secret", value: fresh }).onConflictDoNothing();
    s = (await db.query.appSettings.findFirst({ where: eq(schema.appSettings.key, "auth_secret") }))!.value;
  }
  cachedSecret = new TextEncoder().encode(s);
  return cachedSecret;
}

export const hashPassword = (pw: string) => bcrypt.hash(pw, 10);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

export async function createSession(userId: string) {
  const token = await new SignJWT({ sub: userId }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(`${MAX_AGE}s`).sign(await secret());
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: MAX_AGE });
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function sessionUserId(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, await secret());
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

export const currentUser = cache(async () => {
  const id = await sessionUserId();
  if (!id) return null;
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, id), with: { gym: true, memberships: { with: { org: true } } } });
  return user ?? null;
});

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof currentUser>>>;

export async function requireUser(next = "/dashboard"): Promise<CurrentUser> {
  const u = await currentUser();
  if (!u) redirect(`/login?next=${encodeURIComponent(next)}`);
  return u;
}

/** Organisations the user can administer (superadmins get all). */
export async function adminOrgs(user: CurrentUser) {
  if (user.role === "SUPERADMIN") return db.query.organisations.findMany({ orderBy: (o, { desc, asc }) => [desc(o.isHome), asc(o.name)] });
  const ids = user.memberships.filter((m) => m.role === "OWNER" || m.role === "ADMIN").map((m) => m.orgId);
  if (!ids.length) return [];
  return db.query.organisations.findMany({ where: inArray(schema.organisations.id, ids) });
}

export async function canAdminOrg(user: CurrentUser, orgId: string) {
  if (user.role === "SUPERADMIN") return true;
  return user.memberships.some((m) => m.orgId === orgId && (m.role === "OWNER" || m.role === "ADMIN"));
}

export async function canJudgeOrg(user: CurrentUser, orgId: string) {
  if (user.role === "SUPERADMIN") return true;
  return user.memberships.some((m) => m.orgId === orgId);
}

export async function requireEventAdmin(eventId: string) {
  const user = await requireUser("/admin");
  const ev = await db.query.events.findFirst({ where: eq(schema.events.id, eventId), with: { org: true } });
  if (!ev || !(await canAdminOrg(user, ev.orgId))) redirect("/admin");
  return { user, event: ev };
}

export async function requireOrgAdmin(orgId: string) {
  const user = await requireUser("/admin");
  if (!(await canAdminOrg(user, orgId))) redirect("/admin");
  const org = await db.query.organisations.findFirst({ where: eq(schema.organisations.id, orgId) });
  if (!org) redirect("/admin");
  return { user, org };
}

export async function isOrgMember(userId: string, orgId: string) {
  const m = await db.query.orgMembers.findFirst({ where: and(eq(schema.orgMembers.userId, userId), eq(schema.orgMembers.orgId, orgId)) });
  return !!m;
}
