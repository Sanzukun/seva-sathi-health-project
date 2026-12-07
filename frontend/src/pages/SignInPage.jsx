import { Link, useSearchParams } from "react-router-dom";
import { SignIn, SignUp } from "@clerk/react";
import { safePath } from "@/lib/api";
import { BrandMark } from "@/components/cq/PublicLayout";

function AuthShell({ children }) {
  return (
    <div className="flex min-h-screen bg-cq-cream text-cq-ink">
      <aside className="hidden w-[42%] flex-col justify-between bg-cq-ink p-10 text-white lg:flex">
        <span className="text-white"><BrandMark /></span>
        <div className="space-y-4">
          <h1 className="text-4xl font-extrabold leading-tight">Sign in to Sehat Sathi</h1>
          <p className="text-white/70">Patients: request appointments and track your queue status. Clinic staff: manage your clinic's requests and queue.</p>
        </div>
        <p className="text-sm text-white/50">Clinic and admin access is given only by the Sehat Sathi admin.</p>
      </aside>
      <div className="flex flex-1 flex-col items-center justify-center gap-5 px-4 py-10">
        <div className="lg:hidden"><BrandMark /></div>
        <p className="max-w-sm text-center text-sm text-cq-muted" data-testid="signin-note">
          Sign in with Google. Browsing doctors needs no account.{" "}
          <Link to="/" className="font-semibold text-cq-accent underline">Find a doctor</Link>
        </p>
        {children}
      </div>
    </div>
  );
}

export default function SignInPage() {
  const [params] = useSearchParams();
  const to = safePath(params.get("redirect_url"));
  return (
    <AuthShell>
      <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" withSignUp forceRedirectUrl={to} signUpForceRedirectUrl={to} />
    </AuthShell>
  );
}

export function SignUpPage() {
  const [params] = useSearchParams();
  const to = safePath(params.get("redirect_url"));
  return (
    <AuthShell>
      <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" forceRedirectUrl={to} />
    </AuthShell>
  );
}
