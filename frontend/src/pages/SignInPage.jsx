import { Link } from "react-router-dom";
import { SignIn } from "@clerk/react";
import { BrandMark } from "@/components/cq/PublicLayout";

export default function SignInPage() {
  return (
    <div className="flex min-h-screen bg-cq-cream text-cq-ink">
      <aside className="hidden w-[42%] flex-col justify-between bg-cq-ink p-10 text-white lg:flex">
        <span className="text-white"><BrandMark /></span>
        <div className="space-y-4">
          <h1 className="text-4xl font-extrabold leading-tight">Clinic staff sign-in</h1>
          <p className="text-white/70">Manage requests, check-ins, walk-ins and today's queue for your clinic.</p>
        </div>
        <p className="text-sm text-white/50">Access is given by the Sehat Sathi admin.</p>
      </aside>
      <div className="flex flex-1 flex-col items-center justify-center gap-5 px-4 py-10">
        <div className="lg:hidden"><BrandMark /></div>
        <p className="max-w-sm text-center text-sm text-cq-muted" data-testid="signin-note">
          For clinic staff and admins only. Patients don't need an account.{" "}
          <Link to="/" className="font-semibold text-cq-accent underline">Find a doctor</Link>
        </p>
        <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" withSignUp />
      </div>
    </div>
  );
}
