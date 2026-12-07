import { useCallback, useEffect, useState } from "react";
import { useParams, useSearchParams, useNavigate } from "react-router-dom";
import { useAuth } from "@clerk/react";
import { CheckCircle2, Copy, PauseCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, useApi, usePolling } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { STATUS_STYLE, fmtClock, fmtDate, fmtTime } from "@/lib/format";
import { DemoBadge, EmergencyBanner } from "@/components/cq/PublicLayout";
import { ClinicInfo } from "@/pages/DoctorPage";

const Stat = ({ label, value, testid, big }) => (
  <div className="rounded-2xl bg-cq-cream p-4">
    <p className="text-xs font-semibold text-cq-muted">{label}</p>
    <p data-testid={testid} className={`font-extrabold tabular-nums ${big ? "text-4xl" : "text-2xl"}`}>{value ?? "—"}</p>
  </div>
);

function QueueBlock({ s }) {
  const { t } = useT();
  if (!["checked_in", "in_consultation"].includes(s.status)) return null;
  return (
    <section className="space-y-3 rounded-3xl border-2 border-cq-ink bg-white p-5" data-testid="queue-block">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-cq-muted">{t("yourToken")}</p>
        <p data-testid="status-token" className="font-mono text-5xl font-extrabold tracking-tight text-cq-accent">{s.token}</p>
      </div>
      {s.queue_paused && (
        <p data-testid="queue-paused-notice" className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900"><PauseCircle className="h-4 w-4" /> {t("queuePaused")}</p>
      )}
      {s.status === "checked_in" && (
        <div className="grid grid-cols-2 gap-3">
          <Stat label={t("position")} value={s.position} testid="status-position" big />
          <Stat label={t("nowServing")} value={s.now_serving} testid="status-now-serving" big />
          <Stat label={t("peopleAhead")} value={s.people_ahead} testid="status-people-ahead" />
          {s.estimated_wait_minutes != null && (
            <div className="rounded-2xl bg-cq-soft p-4" data-testid="status-estimated-wait">
              <p className="text-xs font-semibold text-cq-deep">{t("estWait")}</p>
              <p className="text-2xl font-extrabold">{t("minutes", { n: s.estimated_wait_minutes })}</p>
              <p className="text-[11px] text-cq-deep">{t("estNote")}</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default function StatusPage() {
  const { token } = useParams();
  const [params] = useSearchParams();
  const { t, lang } = useT();
  const [s, setS] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [needSignIn, setNeedSignIn] = useState(false);
  const { isLoaded, isSignedIn, userId } = useAuth();
  const call = useApi();
  const nav = useNavigate();

  useEffect(() => {
    setS(null);
    setError(null);
  }, [userId, token]);

  const load = useCallback(async () => {
    if (!isLoaded) return;
    setBusy(true);
    try {
      const data = isSignedIn ? await call("get", `/patient/status/${token}`) : (await api.get(`/public/status/${token}`)).data;
      setS(data);
      setError(null);
      setNeedSignIn(false);
    } catch (e) {
      if (e?.response?.status === 403 && !isSignedIn) {
        setS(null);
        setNeedSignIn(true);
      } else {
        setNeedSignIn(false);
        if ([401, 403, 404].includes(e?.response?.status)) setS(null);
        setError(errMsg(e));
      }
    } finally {
      setBusy(false);
    }
  }, [token, isLoaded, isSignedIn, call]);
  usePolling(load, 15000);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/s/${token}`);
      toast.success(t("copied"));
    } catch {
      toast.error(`${window.location.origin}/s/${token}`);
    }
  };

  if (needSignIn) {
    return (
      <section className="space-y-3 rounded-3xl border-2 border-cq-ink bg-white p-5" data-testid="status-signin-gate">
        <h1 className="text-xl font-bold">{t("statusPrivate")}</h1>
        <p className="text-sm text-cq-muted">{t("statusPrivateNote")}</p>
        <button data-testid="status-signin-button" onClick={() => nav(`/sign-in?redirect_url=${encodeURIComponent(`/s/${token}`)}`)}
          className="inline-flex h-14 w-full items-center justify-center rounded-2xl bg-cq-accent text-lg font-bold text-white hover:bg-cq-deep">{t("signInGoogle")}</button>
      </section>
    );
  }
  if (error && !s) return <p data-testid="status-error" className="rounded-2xl bg-red-50 p-4 text-red-800">{error}</p>;
  if (!s) return <p className="text-cq-muted">{t("loading")}</p>;

  return (
    <div className="space-y-5">
      {params.get("new") && (
        <div data-testid="request-sent-banner" className="cq-rise flex items-start gap-3 rounded-3xl bg-emerald-50 p-5 text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0" />
          <div><p className="text-lg font-bold">{t("requestSent")}</p><p className="text-sm">{t("saveLink")}</p></div>
        </div>
      )}

      <section className="cq-rise space-y-4 rounded-3xl border border-cq-line bg-white p-5" data-testid="status-card">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-cq-muted">{t("statusTitle")}</p>
          <DemoBadge show={s.is_demo} />
        </div>
        <p data-testid="status-label" className={`inline-flex rounded-full border px-4 py-2 text-lg font-bold ${STATUS_STYLE[s.status] || ""}`}>{t(`st_${s.status}`)}</p>
        <p className="text-sm text-cq-ink/80" data-testid="status-message">{t(`msg_${s.status}`)}</p>
        <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl bg-cq-cream p-4">
          <div>
            <p className="text-xs font-semibold text-cq-muted">{t("refCode")}</p>
            <p data-testid="status-ref-code" className="font-mono text-2xl font-extrabold tracking-wider">{s.ref_code}</p>
          </div>
          <button data-testid="copy-status-link" onClick={copy} className="inline-flex items-center gap-2 rounded-xl border-2 border-cq-ink px-4 py-2 text-sm font-semibold hover:bg-white"><Copy className="h-4 w-4" /> {t("copyLink")}</button>
        </div>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-cq-muted">{t("doctor")}</dt><dd className="font-semibold" data-testid="status-doctor">{s.doctor?.name}<span className="block font-normal text-cq-muted">{s.doctor?.specialty}</span></dd></div>
          <div><dt className="text-cq-muted">{t("when")}</dt><dd className="font-semibold" data-testid="status-when">{fmtDate(s.date, lang)}, {s.slot_time ? fmtTime(s.slot_time) : t("walkin")}</dd></div>
        </dl>
      </section>

      <QueueBlock s={s} />

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-cq-line bg-white px-4 py-3 text-sm" data-testid="status-refresh-info">
        <div>
          <p className="font-semibold" data-testid="status-last-updated">{t("lastUpdated", { time: fmtClock(s.last_updated) })}</p>
          <p className="text-xs text-cq-muted">{t("autoRefresh")}</p>
        </div>
        <button data-testid="status-refresh-button" onClick={load} className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 font-semibold text-cq-accent hover:bg-cq-soft">
          <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} /> {t("refresh")}
        </button>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}

      {s.clinic && <ClinicInfo clinic={s.clinic} />}
      <p className="rounded-2xl bg-cq-sand p-4 text-sm" data-testid="in-app-notice">{t("inAppOnly")}</p>
      <EmergencyBanner />
    </div>
  );
}
