import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Show } from "@clerk/react";
import { ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { errMsg, useApi, usePolling } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { STATUS_STYLE, fmtClock, fmtDate, fmtTime } from "@/lib/format";
import { EmergencyBanner } from "@/components/cq/PublicLayout";

const inputCls = "h-12 w-full rounded-xl border-2 border-cq-line bg-white px-3 text-base outline-none focus:border-cq-accent";

function ProfileCard({ call }) {
  const { t } = useT();
  const [p, setP] = useState(null);
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({ name: "", mobile: "" });
  useEffect(() => {
    call("get", "/patient/profile").then((r) => {
      setP(r.profile);
      setF(r.profile || { name: r.suggested_name || "", mobile: "" });
      if (!r.profile) setEdit(true);
    }).catch((e) => toast.error(errMsg(e)));
  }, [call]);
  const save = async () => {
    try {
      const r = await call("put", "/patient/profile", { data: f });
      setP(r.profile);
      setEdit(false);
      toast.success(t("saved"));
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <section className="space-y-3 rounded-3xl border border-cq-line bg-white p-5" data-testid="patient-profile-card">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold">{t("myDetails")}</h2>
        {!edit && p && <button data-testid="profile-edit-button" onClick={() => setEdit(true)} className="text-sm font-semibold text-cq-accent">{t("edit")}</button>}
      </div>
      {edit ? (
        <div className="space-y-3">
          <input data-testid="profile-name-input" className={inputCls} value={f.name} maxLength={60} placeholder={t("namePh")} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <input data-testid="profile-mobile-input" className={inputCls} inputMode="numeric" maxLength={14} value={f.mobile} placeholder="98XXXXXXXX" onChange={(e) => setF({ ...f, mobile: e.target.value })} />
          <button data-testid="profile-save-button" onClick={save} className="h-12 w-full rounded-xl bg-cq-ink font-semibold text-white hover:bg-cq-accent">{t("save")}</button>
        </div>
      ) : p && (
        <p className="text-sm" data-testid="profile-summary"><span className="font-semibold">{p.name}</span> · +91 {p.mobile}</p>
      )}
    </section>
  );
}

function ApptRow({ a }) {
  const { t, lang } = useT();
  return (
    <Link to={`/s/${a.access_token}`} data-testid={`my-appt-${a.ref_code}`} className="flex items-center gap-3 rounded-2xl border border-cq-line bg-white p-4 hover:border-cq-ink">
      <span className={`grid h-12 min-w-[3.5rem] place-items-center rounded-xl px-2 font-mono text-lg font-extrabold ${a.token ? "bg-cq-ink text-white" : "bg-cq-sand text-cq-muted"}`}>{a.token || "—"}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{a.doctor?.name}</span>
        <span className="block text-sm text-cq-muted">{a.clinic?.name} · {fmtDate(a.date, lang)}{a.slot_time ? `, ${fmtTime(a.slot_time)}` : ""}</span>
        <span className={`mt-1 inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${STATUS_STYLE[a.status] || ""}`}>{t(`st_${a.status}`)}</span>
        {a.status === "checked_in" && a.position && <span className="ml-2 text-xs font-semibold">{t("position")}: {a.position}</span>}
      </span>
      <ChevronRight className="h-5 w-5 text-cq-muted" />
    </Link>
  );
}

function MyList() {
  const { t } = useT();
  const call = useApi();
  const [list, setList] = useState(null);
  const [at, setAt] = useState(null);
  const nav = useNavigate();
  const load = useCallback(async () => {
    try {
      const r = await call("get", "/patient/appointments");
      setList(r.appointments);
      setAt(new Date().toISOString());
    } catch (e) {
      if (e?.response?.status === 401) {
        setList(null);
        return nav("/sign-in?redirect_url=/my", { replace: true });
      }
      toast.error(errMsg(e));
    }
  }, [call, nav]);
  usePolling(load, 15000);
  return (
    <div className="space-y-5" data-testid="my-appointments-page">
      <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{t("myAppts")}</h1>
      <ProfileCard call={call} />
      <section className="space-y-2">
        {at && <p className="text-xs text-cq-muted" data-testid="my-last-updated">{t("lastUpdated", { time: fmtClock(at) })} · {t("autoRefresh")}</p>}
        {list && list.length === 0 && (
          <p className="rounded-2xl border border-dashed border-cq-line bg-white p-6 text-center text-cq-muted" data-testid="my-no-appts">
            {t("noAppts")} <Link to="/" className="font-semibold text-cq-accent underline">{t("backHome")}</Link>
          </p>
        )}
        {list?.map((a) => <ApptRow key={a.ref_code} a={a} />)}
      </section>
      <p className="rounded-2xl bg-cq-sand p-4 text-sm">{t("inAppOnly")}</p>
      <EmergencyBanner />
    </div>
  );
}

export default function MyAppointments() {
  return (
    <>
      <Show when="signed-in"><MyList /></Show>
      <Show when="signed-out"><Navigate to="/sign-in?redirect_url=/my" replace /></Show>
    </>
  );
}
