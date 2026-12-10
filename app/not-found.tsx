import Link from "next/link";
import { Container } from "@/components/ui";

export default function NotFound() {
  return (
    <Container className="py-24 text-center">
      <div className="h-display text-[10rem] leading-none text-signal">No rep.</div>
      <p className="mt-4 text-chalk-dim">That page doesn't exist — or it isn't published yet.</p>
      <Link href="/events" className="btn-primary mt-8">Find an event</Link>
    </Container>
  );
}
