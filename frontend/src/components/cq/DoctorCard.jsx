import { Link } from "react-router-dom";
import { CalendarClock, MapPin } from "lucide-react";
import { useT } from "@/lib/i18n";
import { fmtTime, relDay } from "@/lib/format";
import { DemoBadge } from "@/components/cq/PublicLayout";

export const Initials = ({ name, size = "h-12 w-12 text-base" }) => {
  const parts = (name || "").replace(/^Dr\.?\s*/i, "").replace(/\(DEMO\)/, "").trim().split(/\s+/);
  const ini = (parts[0]?.[0] || "") + (parts[1]?.[0] || "");
  return (
    <span className={`grid shrink-0 place-items-center rounded-2xl bg-cq-soft font-bold text-cq-deep ${size}`} aria-hidden>
      {ini.toUpperCase()}
    </span>
  );
};

export const NextSlot = ({ slot, today }) => {
  const { t, lang } = useT();
  if (!slot) return <span className="text-cq-muted">{t("noSlots")}</span>;
  return (
    <span className="font-semibold text-emerald-700">
      {relDay(slot.date, today, t, lang)}, {fmtTime(slot.time)}
    </span>
  );
};

export default function DoctorCard({ d, today, index = 0 }) {
  const { t } = useT();
  return (
    <article
      data-testid={`doctor-card-${d.id}`}
      className="cq-rise flex flex-col gap-4 rounded-3xl border border-cq-line bg-white p-5 transition-shadow hover:shadow-[0_8px_30px_-12px_rgba(31,26,23,0.25)]"
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
    >
      <div className="flex items-start gap-3">
        <Initials name={d.name} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold leading-snug">{d.name}</h3>
            <DemoBadge show={d.is_demo} testid={`doctor-demo-${d.id}`} />
          </div>
          <p className="text-sm font-medium text-cq-accent">{d.specialty}</p>
          <p className="mt-1 flex items-center gap-1 text-sm text-cq-muted">
            <MapPin className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{d.clinic?.name} · {d.clinic?.area}</span>
          </p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-cq-cream px-4 py-3 text-sm">
        <span className="flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-cq-muted" />
          <span>
            <span className="block text-xs text-cq-muted">{t("nextSlot")}</span>
            <NextSlot slot={d.next_slot} today={today} />
          </span>
        </span>
        <span className="text-right">
          <span className="block text-xs text-cq-muted">{t("fee")}</span>
          <span className="font-semibold">{d.fee != null ? `₹${d.fee}` : "—"}</span>
        </span>
      </div>
      <Link
        to={`/doctor/${d.id}`}
        data-testid={`view-doctor-${d.id}`}
        className="inline-flex h-12 items-center justify-center rounded-xl bg-cq-ink font-semibold text-white transition-colors hover:bg-cq-accent"
      >
        {t("viewDoctor")}
      </Link>
    </article>
  );
}
