import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Show, UserButton } from "@clerk/react";
import { PhoneCall, Search, ShieldCheck } from "lucide-react";
import { LANGS, useT } from "@/lib/i18n";
import { telHref, isDemoPhone } from "@/lib/format";
import HelpChat from "@/components/cq/HelpChat";

const LOGO_URL = "https://customer-assets-gfyr7b9c.emergentagent.net/job_carequeue-asansol--97kb3wni/artifacts/5e3e0582e34c18b0_ChatGPT%20Image%20Dec%207%2C%202026%2C%2011_22_35%20AM.png";

export const BrandMark = ({ light = false }) => (
  <Link to="/" data-testid="brand-home-link" className={`flex items-center gap-2 font-extrabold ${light ? "text-white" : "text-cq-ink"}`}>
    <img src={LOGO_URL} alt="" width="36" height="36" className="h-9 w-9 rounded-xl bg-white object-contain" />
    <span className="text-lg tracking-tight">Sehat Sathi</span>
  </Link>
);

export const LangSwitch = () => {
  const { lang, setLang } = useT();
  return (
    <div className="flex rounded-full border border-cq-line bg-white p-0.5" role="group" aria-label="Language">
      {LANGS.map((l) => (
        <button
          key={l.code}
          data-testid={`lang-${l.code}`}
          onClick={() => setLang(l.code)}
          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${lang === l.code ? "bg-cq-ink text-white" : "text-cq-muted hover:text-cq-ink"}`}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
};

export const EmergencyBanner = () => {
  const { t } = useT();
  return (
    <div data-testid="emergency-banner" className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <PhoneCall className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <p>{t("emergency")}</p>
    </div>
  );
};

export const DemoBadge = ({ show, testid = "demo-badge" }) =>
  show ? (
    <span data-testid={testid} className="inline-flex items-center rounded-full border border-dashed border-cq-accent px-2 py-0.5 text-[11px] font-bold tracking-wide text-cq-accent">
      DEMO
    </span>
  ) : null;

export const CallClinicButton = ({ phone, className = "" }) => {
  const { t } = useT();
  const href = telHref(phone);
  if (!href) return null;
  return (
    <a
      href={href}
      data-testid="call-clinic-button"
      className={`inline-flex h-12 items-center justify-center gap-2 rounded-xl border-2 border-cq-ink bg-white px-5 font-semibold text-cq-ink transition-colors hover:bg-cq-sand ${className}`}
    >
      <PhoneCall className="h-4 w-4" /> {t("callClinic")}
      {isDemoPhone(phone) && <span className="text-xs font-medium text-cq-muted">(DEMO number)</span>}
    </a>
  );
};

export default function PublicLayout() {
  const { t } = useT();
  const loc = useLocation();
  return (
    <div className="min-h-screen bg-cq-cream text-cq-ink">
      <header className="sticky top-0 z-30 border-b border-cq-line/70 bg-cq-cream/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <BrandMark />
          <div className="flex items-center gap-2">
            <NavLink to="/status" data-testid="nav-check-status" className="hidden items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold text-cq-ink hover:bg-cq-sand sm:flex">
              <Search className="h-4 w-4" /> {t("checkStatus")}
            </NavLink>
            <LangSwitch />
            <Show when="signed-out">
              <Link to={`/sign-in?redirect_url=${encodeURIComponent(loc.pathname)}`} data-testid="nav-sign-in" className="rounded-full bg-cq-ink px-3 py-1.5 text-sm font-semibold text-white hover:bg-cq-accent">{t("signIn")}</Link>
            </Show>
            <Show when="signed-in">
              <NavLink to="/my" data-testid="nav-my-appointments" className="rounded-full px-3 py-1.5 text-sm font-semibold hover:bg-cq-sand">{t("myApptsShort")}</NavLink>
              <span data-testid="patient-user-menu"><UserButton /></span>
            </Show>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-32 pt-5">
        <Outlet />
      </main>
      <footer className="border-t border-cq-line bg-white/60">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-cq-muted">
          <p>{t("pilotNote")}</p>
          <div className="flex gap-4">
            <Link to="/status" data-testid="footer-status-link" className="hover:text-cq-ink">{t("checkStatus")}</Link>
            <Link to="/privacy" data-testid="footer-privacy-link" className="hover:text-cq-ink">{t("privacy")}</Link>
            <Link to="/staff" data-testid="footer-staff-link" className="inline-flex items-center gap-1 hover:text-cq-ink">
              <ShieldCheck className="h-4 w-4" /> {t("staff")}
            </Link>
          </div>
        </div>
      </footer>
      <HelpChat />
    </div>
  );
}
