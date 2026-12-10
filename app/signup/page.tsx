import Link from "next/link";
import { signup } from "@/app/actions/auth";
import { Container, Field, Notice } from "@/components/ui";

export const metadata = { title: "Sign up" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; email?: string }> }) {
  const sp = await searchParams;
  return (
    <Container className="max-w-md py-16">
      <h1 className="h-display text-6xl">Sign up</h1>
      <p className="mt-2 text-sm text-chalk-dim">One account for every GRAFT competition — your results history follows you.</p>
      {sp.error && <div className="mt-6"><Notice tone="bad">{sp.error}</Notice></div>}
      <form action={signup} className="mt-8 space-y-4">
        <input type="hidden" name="next" value={sp.next ?? "/dashboard"} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="First name"><input name="firstName" required autoComplete="given-name" className="input" /></Field>
          <Field label="Surname"><input name="lastName" required autoComplete="family-name" className="input" /></Field>
        </div>
        <Field label="Email"><input name="email" type="email" required defaultValue={sp.email} autoComplete="email" className="input" /></Field>
        <Field label="Password" hint="At least 8 characters"><input name="password" type="password" required minLength={8} autoComplete="new-password" className="input" /></Field>
        <Field label="Gender (for division eligibility)">
          <select name="gender" className="input" defaultValue=""><option value="">Prefer not to say</option><option value="MALE">Male</option><option value="FEMALE">Female</option></select>
        </Field>
        <button className="btn-primary w-full">Create account</button>
      </form>
      <p className="mt-6 text-sm text-chalk-dim">Already registered? <Link href={`/login?next=${encodeURIComponent(sp.next ?? "/dashboard")}`} className="accent underline">Log in</Link></p>
    </Container>
  );
}
