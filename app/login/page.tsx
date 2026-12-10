import Link from "next/link";
import { login } from "@/app/actions/auth";
import { Container, Field, Notice } from "@/components/ui";

export const metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  return (
    <Container className="max-w-md py-16">
      <h1 className="h-display text-6xl">Log in</h1>
      <p className="mt-2 text-sm text-chalk-dim">Manage your registrations, submit scores and accept invitations.</p>
      {sp.error && <div className="mt-6"><Notice tone="bad">{sp.error}</Notice></div>}
      <form action={login} className="mt-8 space-y-4">
        <input type="hidden" name="next" value={sp.next ?? "/dashboard"} />
        <Field label="Email"><input name="email" type="email" required autoComplete="email" className="input" /></Field>
        <Field label="Password"><input name="password" type="password" required autoComplete="current-password" className="input" /></Field>
        <button className="btn-primary w-full">Log in</button>
      </form>
      <p className="mt-6 text-sm text-chalk-dim">New here? <Link href={`/signup?next=${encodeURIComponent(sp.next ?? "/dashboard")}`} className="accent underline">Create an athlete account</Link></p>
    </Container>
  );
}
