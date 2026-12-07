import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { api, errMsg, myRequests } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { fmtDate, fmtTime } from "@/lib/format";
import { EmergencyBanner } from "@/components/cq/PublicLayout";

export default function StatusLookup() {
  const { t, lang } = useT();
  const nav = useNavigate();
  const [ref, setRef] = useState("");
  const [mobile, setMobile] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const mine = myRequests();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.post("/public/status/lookup", { ref_code: ref, mobile });
      nav(`/s/${data.access_token}`);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const cls = "h-14 w-full rounded-xl border-2 border-cq-line bg-white px-4 text-base outline-none focus:border-cq-accent";
  return (
    <div className="mx-auto max-w-lg space-y-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{t("lookupTitle")}</h1>
        <p className="text-sm text-cq-muted">{t("lookupHint")}</p>
      </header>
      <form onSubmit={submit} className="space-y-4 rounded-3xl border border-cq-line bg-white p-5" data-testid="status-lookup-form">
        <label className="block space-y-1.5">
          <span className="text-sm font-semibold">{t("refCode")}</span>
          <input data-testid="lookup-ref-input" className={`${cls} font-mono uppercase tracking-wider`} placeholder="CQ-XXXXXX" value={ref} onChange={(e) => setRef(e.target.value)} required maxLength={12} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-semibold">{t("mobile")}</span>
          <input data-testid="lookup-mobile-input" className={cls} inputMode="numeric" placeholder="98XXXXXXXX" value={mobile} onChange={(e) => setMobile(e.target.value)} required maxLength={14} />
        </label>
        {error && <p data-testid="lookup-error" role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <button data-testid="lookup-submit-button" disabled={busy} className="h-14 w-full rounded-2xl bg-cq-accent text-lg font-bold text-white hover:bg-cq-deep disabled:opacity-60">{t("lookupBtn")}</button>
      </form>
      {mine.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-base font-bold">{t("myRequests")}</h2>
          {mine.map((r) => (
            <Link key={r.token} to={`/s/${r.token}`} data-testid={`my-request-${r.ref}`} className="flex items-center justify-between rounded-2xl border border-cq-line bg-white p-4 hover:border-cq-ink">
              <span>
                <span className="block font-mono font-bold">{r.ref}</span>
                <span className="text-sm text-cq-muted">{r.doctor} · {fmtDate(r.date, lang)}{r.slot ? `, ${fmtTime(r.slot)}` : ""}</span>
              </span>
              <ChevronRight className="h-5 w-5 text-cq-muted" />
            </Link>
          ))}
        </section>
      )}
      <EmergencyBanner />
    </div>
  );
}
