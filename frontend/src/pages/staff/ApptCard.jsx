import { Info } from "lucide-react";
import { STATUS_STYLE, fmtTime, fmtDate } from "@/lib/format";

export const STAFF_STATUS = {
  awaiting: "Awaiting confirmation",
  confirmed: "Confirmed",
  declined: "Declined",
  checked_in: "Waiting",
  in_consultation: "With doctor",
  completed: "Completed",
  no_show: "No-show",
};

export const StatusPill = ({ status }) => (
  <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${STATUS_STYLE[status] || ""}`}>{STAFF_STATUS[status] || status}</span>
);

const BTN = {
  primary: "bg-cq-accent text-white hover:bg-cq-deep",
  dark: "bg-cq-ink text-white hover:bg-black",
  ghost: "border border-cq-line bg-white hover:border-cq-ink",
  danger: "border border-red-200 bg-white text-red-700 hover:bg-red-50",
};

export const ActBtn = ({ variant = "ghost", className = "", ...p }) => (
  <button {...p} className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition-colors disabled:opacity-40 ${BTN[variant]} ${className}`} />
);

export default function ApptCard({ a, actions = [], onDetails, showDate }) {
  return (
    <article data-testid={`appt-card-${a.id}`} className="cq-rise flex flex-col gap-3 rounded-2xl border border-cq-line bg-white p-4 sm:flex-row sm:items-center">
      <div className="flex flex-1 items-center gap-3">
        <span className={`grid h-12 min-w-[3.5rem] place-items-center rounded-xl px-2 font-mono text-lg font-extrabold ${a.token ? "bg-cq-ink text-white" : "bg-cq-sand text-cq-muted"}`} data-testid={`appt-token-${a.id}`}>
          {a.token || (a.slot_time ? fmtTime(a.slot_time).replace(" ", "\u00a0") : "—")}
        </span>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-bold" data-testid={`appt-name-${a.id}`}>
            {a.first_name}
            {a.kind === "walkin" && <span className="rounded-full bg-cq-soft px-2 py-0.5 text-[11px] font-bold text-cq-deep">Walk-in</span>}
            <StatusPill status={a.status} />
          </p>
          <p className="text-xs text-cq-muted">
            {showDate && `${fmtDate(a.date)} · `}
            {a.slot_time ? `Slot ${fmtTime(a.slot_time)}` : "No slot (walk-in)"} · {a.ref_code}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {actions.map((x) => <ActBtn key={x.testid} data-testid={x.testid} variant={x.variant} onClick={x.onClick} disabled={x.disabled} aria-label={x.aria}>{x.label}</ActBtn>)}
        <ActBtn data-testid={`appt-details-${a.id}`} onClick={() => onDetails(a)} aria-label="Details"><Info className="h-4 w-4" /></ActBtn>
      </div>
    </article>
  );
}
