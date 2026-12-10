"use server";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/auth";

const safeNext = (n: FormDataEntryValue | null) => {
  const s = typeof n === "string" ? n : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/dashboard";
};

export async function login(fd: FormData) {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const next = safeNext(fd.get("next"));
  const user = await db.query.users.findFirst({ where: eq(schema.users.email, email) });
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    redirect(`/login?error=${encodeURIComponent("Email or password is incorrect")}&next=${encodeURIComponent(next)}`);
  }
  await createSession(user.id);
  redirect(next);
}

const SignupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  firstName: z.string().min(1, "First name is required").max(60),
  lastName: z.string().min(1, "Last name is required").max(60),
  gender: z.enum(["MALE", "FEMALE"]).optional(),
});

export async function signup(fd: FormData) {
  const next = safeNext(fd.get("next"));
  const parsed = SignupSchema.safeParse({
    email: String(fd.get("email") ?? "").trim().toLowerCase(),
    password: fd.get("password"),
    firstName: String(fd.get("firstName") ?? "").trim(),
    lastName: String(fd.get("lastName") ?? "").trim(),
    gender: fd.get("gender") || undefined,
  });
  if (!parsed.success) redirect(`/signup?error=${encodeURIComponent(parsed.error.issues[0].message)}&next=${encodeURIComponent(next)}`);
  const exists = await db.query.users.findFirst({ where: eq(schema.users.email, parsed.data.email) });
  if (exists) redirect(`/login?error=${encodeURIComponent("You already have an account — log in")}&next=${encodeURIComponent(next)}`);
  const [u] = await db.insert(schema.users).values({ ...parsed.data, passwordHash: await hashPassword(parsed.data.password) }).returning();
  // The platform owner (ADMIN_EMAIL) becomes superadmin + owner of the home organisation on sign-up
  const adminEmail = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  if (adminEmail && u.email === adminEmail) {
    await db.update(schema.users).set({ role: "SUPERADMIN" }).where(eq(schema.users.id, u.id));
    const home = await db.query.organisations.findFirst({ where: eq(schema.organisations.isHome, true) });
    if (home) await db.insert(schema.orgMembers).values({ orgId: home.id, userId: u.id, role: "OWNER" }).onConflictDoNothing();
  }
  // Link any team slots already waiting for this email
  await db.update(schema.teamMembers).set({ userId: u.id }).where(eq(schema.teamMembers.email, u.email));
  await createSession(u.id);
  redirect(next);
}

export async function logout() {
  await destroySession();
  redirect("/");
}
