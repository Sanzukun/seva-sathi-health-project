import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Check } from "lucide-react";
import { api, errMsg, safePath, useApi } from "@/lib/api";
import { useAuth } from "@clerk/react";
import { useT } from "@/lib/i18n";
import { fmtDate, fmtTime } from "@/lib/format";
import { EmergencyBanner } from "@/components/cq/PublicLayout";
import { BackLink } from "@/pages/DoctorPage";

const Steps = ({ step }) => {
  const { t } = useT();
  const labels = [t("stepWhen"), t("stepYou"), t("stepReview")];
  return (
    <ol className="flex gap-2" data-testid="booking-steps">
      {labels.map((l, i) => (
        <li key={l} className="flex-1">
          <div className={`h-1.5 rounded-full ${i <= step ? "bg-cq-accent" : "bg-cq-line"}`} />
          <p className={`mt-1.5 text-xs font-semibold ${i === step ? "text-cq-ink" : "text-cq-muted"}`}>{i + 1}. {l}</p>
        </li>
      ))}
    </ol>
  );
};

function DatePicker({ days, value, onChange }) {
  const { t, lang } = useT();
  return (
    <div className="cq-scroll -mx-4 flex gap-2 overflow-x-auto px-4 pb-1" data-testid="date-picker">
      {days.map((d) => {
        const closed = d.total === 0;
        const on = value === d.date;
        return (
          <button
            key={d.date}
            data-testid={`date-option-${d.date}`}
            disabled={closed || d.available === 0}
            onClick={() => onChange(d.date)}
            className={`flex w-20 shrink-0 flex-col items-center rounded-2xl border-2 px-2 py-3 transition-colors disabled:opacity-40 ${on ? "border-cq-accent bg-cq-soft" : "border-cq-line bg-white hover:border-cq-ink"}`}
          >
            <span className="text-xs font-semibold text-cq-muted">{fmtDate(d.date, lang, { weekday: "short" })}</span>
            <span className="text-xl font-bold">{fmtDate(d.date, "en", { day: "numeric" })}</span>
            <span className="text-[11px] font-medium text-cq-muted">{closed ? t("closed") : d.available ? t("free", { n: d.available }) : t("full")}</span>
          </button>
        );
      })}
    </div>
  );
}

function SlotGrid({ slots, value, onChange }) {
  const { t } = useT();
  if (!slots.length || !slots.some((s) => s.available)) {
    return <p data-testid="no-slots-day" className="rounded-2xl border border-dashed border-cq-line bg-white p-4 text-sm text-cq-muted">{t("noSlotsDay")}</p>;
  }
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" data-testid="slot-grid">
      {slots.filter((s) => !s.past).map((s) => (
        <button
          key={s.time}
          data-testid={`slot-option-${s.time.replace(":", "")}`}
          disabled={!s.available}
          onClick={() => onChange(s.time)}
          className={`rounded-xl border-2 px-2 py-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:bg-cq-sand disabled:text-cq-muted disabled:line-through ${value === s.time ? "border-cq-accent bg-cq-accent text-white" : "border-cq-line bg-white hover:border-cq-ink"}`}
        >
          {fmtTime(s.time)}
          {!s.available && <span className="block text-[10px] font-medium no-underline">{t("full")}</span>}
        </button>
      ))}
    </div>
  );
}

const Field = ({ label, hint, children }) => (
  <label className="block space-y-1.5">
    <span className="text-sm font-semibold">{label}</span>
    {children}
    {hint && <span className="block text-xs text-cq-muted">{hint}</span>}
  </label>
);

const inputCls = "h-14 w-full rounded-xl border-2 border-cq-line bg-white px-4 text-base outline-none focus:border-cq-accent";

export default function BookPage() {
  const { doctorId } = useParams();
  const { t, lang } = useT();
  const nav = useNavigate();
  const clientKey = useRef(window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const [info, setInfo] = useState(null);
  const [loadErr, setLoadErr] = useState(null);
  const [step, setStep] = useState(0);
  const [date, setDate] = useState("");
  const [slots, setSlots] = useState([]);
  const [slot, setSlot] = useState("");
  const [form, setForm] = useState({ name: "", mobile: "", reason: "" });
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const { isLoaded, isSignedIn } = useAuth();
  const call = useApi();
  const [saveProfile, setSaveProfile] = useState(true);
  const [hasProfile, setHasProfile] = useState(false);

  useEffect(() => {
    if (!isSignedIn) return;
    call("get", "/patient/profile").then((r) => {
      if (r.profile) {
        setForm((f) => ({ ...f, name: f.name || r.profile.name, mobile: f.mobile || r.profile.mobile }));
        setHasProfile(true);
      } else if (r.suggested_name) {
        setForm((f) => ({ ...f, name: f.name || r.suggested_name }));
      }
    }).catch((e) => setError(errMsg(e)));
  }, [isSignedIn, call]);

  const loadInfo = useCallback(() => {
    api.get(`/public/doctors/${doctorId}`).then((r) => {
      setInfo(r.data);
      setDate((cur) => cur || r.data.next_slot?.date || r.data.days.find((d) => d.available)?.date || r.data.days[0]?.date);
    }).catch((e) => setLoadErr(errMsg(e)));
  }, [doctorId]);
  useEffect(() => { loadInfo(); }, [loadInfo]);

  const loadSlots = useCallback(() => {
    if (!date) return;
    api.get(`/public/doctors/${doctorId}/slots`, { params: { date } }).then((r) => setSlots(r.data.slots)).catch((e) => setError(errMsg(e)));
  }, [doctorId, date]);
  useEffect(() => { loadSlots(); }, [loadSlots]);

  const mobileDigits = form.mobile.replace(/\D/g, "");
  const next = () => {
    setError(null);
    if (step === 0 && (!date || !slot)) return setError(t("errSlot"));
    if (step === 1) {
      if (form.name.trim().length < 2) return setError(t("errName"));
      if (!/^[6-9]\d{9}$/.test(mobileDigits)) return setError(t("errMobile"));
    }
    setStep((s) => s + 1);
  };

  const submit = async () => {
    if (submitting) return;
    if (!agree) return setError(t("errAgree"));
    setSubmitting(true);
    setError(null);
    try {
      const data = await call("post", "/patient/appointments", { data: {
        doctor_id: doctorId, date, slot_time: slot, patient_name: form.name.trim(), mobile: mobileDigits,
        reason: form.reason.trim() || null, client_key: clientKey.current, save_profile: saveProfile,
      } });
      nav(`/s/${data.access_token}?new=1`, { replace: true });
    } catch (e) {
      const msg = errMsg(e);
      setError(msg);
      setSubmitting(false);
      if (e?.response) clientKey.current = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      if ([409, 422].includes(e?.response?.status) && /slot|time|date/i.test(msg)) {
        setSlot("");
        setStep(0);
        loadSlots();
        loadInfo();
      }
    }
  };

  if (loadErr) return <div className="space-y-4"><BackLink /><p data-testid="book-error" className="rounded-2xl bg-red-50 p-4 text-red-800">{loadErr}</p></div>;
  if (!info) return <p className="text-cq-muted">{t("loading")}</p>;
  const { doctor, clinic } = info;

  return (
    <div className="space-y-5">
      <BackLink />
      <header className="space-y-1">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t("requestAppt")}</h1>
        <p className="text-sm text-cq-muted" data-testid="book-doctor-summary">{doctor.name} · {doctor.specialty} · {clinic.name}, {clinic.area}</p>
      </header>
      <Steps step={step} />

      {isLoaded && !isSignedIn && (
        <section className="cq-rise space-y-3 rounded-3xl border-2 border-cq-ink bg-white p-5" data-testid="book-signin-gate">
          <h2 className="text-lg font-bold">{t("signInToBook")}</h2>
          <p className="text-sm text-cq-muted">{t("signInToBookNote")}</p>
          <button data-testid="book-signin-button" onClick={() => nav(`/sign-in?redirect_url=${encodeURIComponent(safePath(window.location.pathname))}`)}
            className="inline-flex h-14 w-full items-center justify-center rounded-2xl bg-cq-accent text-lg font-bold text-white hover:bg-cq-deep">
            {t("signInGoogle")}
          </button>
        </section>
      )}
      {isSignedIn && (<>

      {step === 0 && (
        <section className="cq-rise space-y-5">
          <div className="space-y-2"><h2 className="text-base font-bold">{t("pickDate")}</h2><DatePicker days={info.days} value={date} onChange={(d) => { setDate(d); setSlot(""); }} /></div>
          <div className="space-y-2"><h2 className="text-base font-bold">{t("pickTime")}</h2><SlotGrid slots={slots} value={slot} onChange={setSlot} /></div>
        </section>
      )}

      {step === 1 && (
        <section className="cq-rise space-y-4">
          {hasProfile && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900" data-testid="profile-prefilled">{t("prefilled")}</p>}
          <Field label={t("patientName")}>
            <input data-testid="patient-name-input" className={inputCls} value={form.name} maxLength={60} autoComplete="name" placeholder={t("namePh")} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label={t("mobile")} hint={t("mobileHint")}>
            <div className="flex h-14 items-center rounded-xl border-2 border-cq-line bg-white focus-within:border-cq-accent">
              <span className="px-4 font-semibold text-cq-muted">+91</span>
              <input data-testid="patient-mobile-input" inputMode="numeric" autoComplete="tel-national" maxLength={11} className="h-full flex-1 bg-transparent pr-4 text-base outline-none" value={form.mobile} placeholder="98XXXXXXXX" onChange={(e) => setForm({ ...form, mobile: e.target.value.replace(/[^\d ]/g, "") })} />
            </div>
          </Field>
          <Field label={t("reason")} hint={t("reasonHint")}>
            <textarea data-testid="patient-reason-input" rows={2} maxLength={200} className="w-full rounded-xl border-2 border-cq-line bg-white p-4 text-base outline-none focus:border-cq-accent" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </Field>
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" data-testid="save-profile-checkbox" checked={saveProfile} onChange={(e) => setSaveProfile(e.target.checked)} className="h-5 w-5 accent-[#C2410C]" />
            {t("saveDetails")}
          </label>
        </section>
      )}

      {step === 2 && (
        <section className="cq-rise space-y-4">
          <dl className="divide-y divide-cq-line rounded-3xl border border-cq-line bg-white" data-testid="booking-review">
            {[
              [t("doctor"), `${doctor.name} · ${doctor.specialty}`],
              [t("clinic"), `${clinic.name}, ${clinic.area}`],
              [t("when"), `${fmtDate(date, lang, { weekday: "long", day: "numeric", month: "long" })}, ${fmtTime(slot)}`],
              [t("patientName"), form.name.trim()],
              [t("mobile"), `+91 ${mobileDigits}`],
              [t("fee"), doctor.fee != null ? `₹${doctor.fee}` : t("feeNA")],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-5 py-3.5 text-sm"><dt className="text-cq-muted">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>
            ))}
          </dl>
          <label className="flex items-start gap-3 rounded-2xl bg-white p-4 text-sm">
            <input type="checkbox" data-testid="agree-checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[#C2410C]" />
            <span>{t("agree")} <Link to="/privacy" target="_blank" className="font-semibold text-cq-accent underline">{t("readPrivacy")}</Link></span>
          </label>
        </section>
      )}

      {error && <p data-testid="booking-error" role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800">{error}</p>}
      </>)}
      <EmergencyBanner />

      {isSignedIn && (
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-cq-line bg-white/95 p-4 backdrop-blur">
        <div className="mx-auto flex max-w-5xl gap-3">
          {step > 0 && (
            <button data-testid="booking-back-button" onClick={() => { setError(null); setStep(step - 1); }} className="h-14 rounded-2xl border-2 border-cq-line px-5 font-semibold">{t("back")}</button>
          )}
          {step < 2 ? (
            <button data-testid="booking-continue-button" onClick={next} className="h-14 flex-1 rounded-2xl bg-cq-accent text-lg font-bold text-white transition-colors hover:bg-cq-deep">
              {t("continue")}{step === 0 && slot ? ` · ${fmtTime(slot)}` : ""}
            </button>
          ) : (
            <button data-testid="booking-submit-button" onClick={submit} disabled={submitting} className="inline-flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-cq-accent text-lg font-bold text-white transition-colors hover:bg-cq-deep disabled:opacity-60">
              {submitting ? t("sending") : <><Check className="h-5 w-5" /> {t("sendRequest")}</>}
            </button>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
