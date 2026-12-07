import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Clock, IndianRupee, MapPin, Phone } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { fmtDays, fmtTime } from "@/lib/format";
import { CallClinicButton, DemoBadge, EmergencyBanner } from "@/components/cq/PublicLayout";
import { Initials, NextSlot } from "@/components/cq/DoctorCard";

export const BackLink = ({ to = -1 }) => {
  const { t } = useT();
  const nav = useNavigate();
  return (
    <button data-testid="back-button" onClick={() => (typeof to === "number" ? nav(to) : nav(to))} className="inline-flex items-center gap-1 text-sm font-semibold text-cq-muted hover:text-cq-ink">
      <ArrowLeft className="h-4 w-4" /> {t("back")}
    </button>
  );
};

export const HoursList = ({ hours }) => (
  <ul className="space-y-1" data-testid="hours-list">
    {(hours || []).map((h, i) => (
      <li key={i} className="text-sm"><span className="font-semibold">{fmtDays(h.days)}</span> · {fmtTime(h.start)} – {fmtTime(h.end)}</li>
    ))}
  </ul>
);

export const ClinicInfo = ({ clinic, showLink = true }) => {
  const { t } = useT();
  return (
    <section className="space-y-4 rounded-3xl border border-cq-line bg-white p-5" data-testid="clinic-info">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-bold md:text-lg">{clinic.name}</h2>
        <DemoBadge show={clinic.is_demo} testid="clinic-demo-badge" />
        <span className="rounded-full bg-cq-sand px-2.5 py-0.5 text-xs font-semibold" data-testid="clinic-location">{clinic.branch ? `${clinic.branch} · ${clinic.area}` : clinic.area}</span>
      </div>
      <p className="flex gap-2 text-sm"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-cq-muted" /> <span data-testid="clinic-address">{clinic.address}</span></p>
      <p className="flex gap-2 text-sm"><Phone className="mt-0.5 h-4 w-4 shrink-0 text-cq-muted" /> <span data-testid="clinic-phone">{clinic.phone || t("noPhone")}</span></p>
      <div className="flex flex-wrap gap-2">
        <CallClinicButton phone={clinic.phone} />
        {showLink && (
          <Link to={`/clinic/${clinic.id}`} data-testid="view-clinic-link" className="inline-flex h-12 items-center rounded-xl px-4 font-semibold text-cq-accent hover:bg-cq-soft">{t("viewClinic")}</Link>
        )}
      </div>
    </section>
  );
};

export default function DoctorPage() {
  const { id } = useParams();
  const { t } = useT();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [today, setToday] = useState("");

  useEffect(() => {
    api.get(`/public/doctors/${id}`).then((r) => setData(r.data)).catch((e) => setError(errMsg(e)));
    api.get("/public/meta").then((r) => setToday(r.data.today)).catch(() => {});
  }, [id]);

  if (error) return <div className="space-y-4"><BackLink to="/" /><p data-testid="doctor-error" className="rounded-2xl bg-red-50 p-4 text-red-800">{error}</p></div>;
  if (!data) return <p className="text-cq-muted">{t("loading")}</p>;
  const { doctor, clinic, next_slot } = data;

  return (
    <div className="space-y-5">
      <BackLink to="/" />
      <section className="cq-rise space-y-4 rounded-3xl border border-cq-line bg-white p-5" data-testid="doctor-profile">
        <div className="flex items-start gap-4">
          <Initials name={doctor.name} photo={doctor.photo_url} size={doctor.photo_url ? "h-36 w-28 sm:h-44 sm:w-36" : "h-16 w-16 text-xl"} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl" data-testid="doctor-name">{doctor.name}</h1>
              <DemoBadge show={doctor.is_demo} />
            </div>
            <p className="font-semibold text-cq-accent">{doctor.specialty}</p>
            <p className="flex items-center gap-1 text-sm font-semibold" data-testid="doctor-location"><MapPin className="h-3.5 w-3.5" />{clinic.branch ? `${clinic.branch} · ${clinic.area}` : clinic.area}</p>
            {doctor.qualification && <p className="text-sm text-cq-muted">{doctor.qualification}</p>}
          </div>
        </div>
        {doctor.is_demo && <p className="text-xs text-cq-muted">{t("demoNote")}</p>}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-cq-cream p-4">
            <p className="flex items-center gap-1 text-xs text-cq-muted"><IndianRupee className="h-3.5 w-3.5" /> {t("fee")}</p>
            <p className="text-xl font-bold" data-testid="doctor-fee">{doctor.fee != null ? `₹${doctor.fee}` : t("feeNA")}</p>
          </div>
          <div className="rounded-2xl bg-cq-cream p-4">
            <p className="text-xs text-cq-muted">{t("nextSlot")}</p>
            <p className="text-sm">{doctor.hours?.length ? <NextSlot slot={next_slot} today={today} /> : <span className="font-semibold text-cq-muted">{t("bookAtClinic")}</span>}</p>
          </div>
        </div>
        <div>
          <p className="mb-1 flex items-center gap-1 text-xs font-semibold text-cq-muted"><Clock className="h-3.5 w-3.5" /> {t("hours")}</p>
          {doctor.schedule_note && <p className="mb-1 text-base font-bold" data-testid="doctor-schedule-note">{doctor.schedule_note}</p>}
          {!doctor.schedule_note && <HoursList hours={doctor.hours} />}
        </div>
      </section>
      <ClinicInfo clinic={clinic} />
      <EmergencyBanner />
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-cq-line bg-white/95 p-4 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-col gap-1">
          {doctor.hours?.length ? (
            <>
              <Link to={`/book/${doctor.id}`} data-testid="request-appointment-button" className="inline-flex h-14 items-center justify-center rounded-2xl bg-cq-accent text-lg font-bold text-white transition-colors hover:bg-cq-deep">
                {t("requestAppt")}
              </Link>
              <p className="text-center text-xs text-cq-muted">{t("requestNote")}</p>
            </>
          ) : (
            <p data-testid="no-online-requests" className="rounded-2xl bg-cq-sand p-3 text-center text-sm font-semibold">{t("noOnline")}</p>
          )}
        </div>
      </div>
    </div>
  );
}
