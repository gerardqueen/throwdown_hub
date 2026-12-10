import { requireUser } from "@/lib/auth";
import { updateProfile } from "@/app/actions/athlete";
import { Container, Field, PageTitle } from "@/components/ui";

export const metadata = { title: "Edit profile" };

export default async function ProfilePage() {
  const u = await requireUser("/dashboard/profile");
  return (
    <Container className="max-w-3xl">
      <PageTitle eyebrow="Athlete profile" title="Edit profile" />
      <form action={updateProfile} className="grid gap-4 sm:grid-cols-2">
        <Field label="First name"><input name="firstName" defaultValue={u.firstName} required className="input" /></Field>
        <Field label="Surname"><input name="lastName" defaultValue={u.lastName} required className="input" /></Field>
        <Field label="Gender"><select name="gender" defaultValue={u.gender ?? ""} className="input"><option value="">—</option><option value="MALE">Male</option><option value="FEMALE">Female</option></select></Field>
        <Field label="Date of birth"><input type="date" name="dob" defaultValue={u.dob?.toISOString().slice(0, 10)} className="input" /></Field>
        <Field label="Gym / affiliate"><input name="gym" defaultValue={u.gym?.name ?? ""} className="input" /></Field>
        <Field label="Nation representing"><input name="nation" defaultValue={u.nation ?? ""} className="input" /></Field>
        <Field label="Height (cm)"><input name="heightCm" type="number" defaultValue={u.heightCm ?? ""} className="input" /></Field>
        <Field label="Weight (kg)"><input name="weightKg" type="number" defaultValue={u.weightKg ?? ""} className="input" /></Field>
        <Field label="Mobile"><input name="phone" type="tel" defaultValue={u.phone ?? ""} className="input" /></Field>
        <Field label="Instagram"><input name="instagram" defaultValue={u.instagram ?? ""} className="input" /></Field>
        <Field label="Emergency contact"><input name="emergencyName" defaultValue={u.emergencyName ?? ""} className="input" /></Field>
        <Field label="Emergency contact phone"><input name="emergencyPhone" type="tel" defaultValue={u.emergencyPhone ?? ""} className="input" /></Field>
        <div className="sm:col-span-2"><button className="btn-primary">Save profile</button></div>
      </form>
    </Container>
  );
}
