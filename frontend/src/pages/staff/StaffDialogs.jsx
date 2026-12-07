import { useEffect, useState } from "react";
import { Copy, PhoneCall } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "@/lib/api";
import { fmtDateTime, fmtTime } from "@/lib/format";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ActBtn, StatusPill } from "@/pages/staff/ApptCard";

const inputCls = "h-12 w-full rounded-xl border-2 border-cq-line bg-white px-3 text-base outline-none focus:border-cq-accent";

export function SlotDialog({ appt, mode, today, onClose, onSubmit }) {
  const [date, setDate] = useState(appt?.date || today);
  const [slot, setSlot] = useState(appt?.slot_time || "");
  const [slots, setSlots] = useState([]);
  const [err, setErr] = useState(null);
  useEffect(() => {
    if (!appt) return;
    setDate(appt.date);
    setSlot(appt.slot_time || "");
  }, [appt]);
  useEffect(() => {
    if (!appt || !date) return;
    setErr(null);
    api.get(`/public/doctors/${appt.doctor_id}/slots`, { params: { date } })
      .then((r) => setSlots(r.data.slots))
      .catch((e) => { setSlots([]); setErr(errMsg(e)); });
  }, [appt, date]);
  const own = appt && date === appt.date;
  return (
    <Dialog open={!!appt} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md rounded-3xl" data-testid="slot-dialog">
        <DialogHeader>
          <DialogTitle>{mode === "confirm" ? `Confirm ${appt?.first_name}'s request` : `Change slot for ${appt?.first_name}`}</DialogTitle>
          <DialogDescription>Keep the requested slot or pick another. Full or past slots can't be chosen.</DialogDescription>
        </DialogHeader>
        <label className="block space-y-1"><span className="text-sm font-semibold">Date</span>
          <input type="date" data-testid="slot-dialog-date" className={inputCls} min={today} value={date} onChange={(e) => { setDate(e.target.value); setSlot(""); }} />
        </label>
        <div className="grid max-h-56 grid-cols-3 gap-2 overflow-y-auto" data-testid="slot-dialog-slots">
          {slots.filter((s) => !s.past).map((s) => {
            const mine = own && s.time === appt.slot_time;
            const ok = s.available || mine;
            return (
              <button key={s.time} data-testid={`slot-dialog-option-${s.time.replace(":", "")}`} disabled={!ok} onClick={() => setSlot(s.time)}
                className={`rounded-xl border-2 py-2 text-sm font-semibold disabled:opacity-35 ${slot === s.time ? "border-cq-accent bg-cq-accent text-white" : "border-cq-line"}`}>
                {fmtTime(s.time)}
              </button>
            );
          })}
          {!slots.length && <p className="col-span-3 text-sm text-cq-muted">{err || "No slots on this day."}</p>}
        </div>
        <ActBtn variant="primary" className="h-12 w-full text-base" data-testid="slot-dialog-submit" disabled={!slot}
          onClick={() => onSubmit({ action: mode, date, slot_time: slot })}>
          {mode === "confirm" ? "Confirm appointment" : "Save new slot"}
        </ActBtn>
      </DialogContent>
    </Dialog>
  );
}

const ACTION_NAME = {
  requested: "Requested online", confirm: "Confirmed", decline: "Declined", reschedule: "Slot changed", check_in: "Checked in",
  no_show: "Marked no-show", start: "Called in", complete: "Completed", walkin_added: "Walk-in added", deleted: "Deleted",
  moved_up: "Moved up", moved_down: "Moved down",
};

export function DetailsDialog({ appt, call, scope, onClose }) {
  const [d, setD] = useState(null);
  useEffect(() => {
    setD(null);
    if (appt) call("get", `/staff/appointments/${appt.id}`, { params: scope }).then(setD).catch((e) => toast.error(errMsg(e)));
  }, [appt, call, scope]);
  return (
    <Dialog open={!!appt} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto rounded-3xl" data-testid="details-dialog">
        <DialogHeader>
          <DialogTitle>Private patient details</DialogTitle>
          <DialogDescription>Don't show this on a shared screen.</DialogDescription>
        </DialogHeader>
        {!d ? <p className="text-sm text-cq-muted">Loading…</p> : (
          <div className="space-y-4 text-sm">
            <dl className="space-y-2">
              <div className="flex justify-between gap-3"><dt className="text-cq-muted">Name</dt><dd className="font-semibold" data-testid="details-name">{d.patient_name}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-cq-muted">Mobile</dt><dd className="font-semibold" data-testid="details-mobile">
                {d.patient_mobile ? <a className="inline-flex items-center gap-1 text-cq-accent" href={`tel:+91${d.patient_mobile}`}><PhoneCall className="h-3.5 w-3.5" />+91 {d.patient_mobile}</a> : "—"}
              </dd></div>
              <div className="flex justify-between gap-3"><dt className="text-cq-muted">Reason</dt><dd className="text-right" data-testid="details-reason">{d.reason || "—"}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-cq-muted">Reference</dt><dd className="font-mono font-bold">{d.ref_code}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-cq-muted">Status</dt><dd><StatusPill status={d.status} /></dd></div>
            </dl>
            <div>
              <p className="mb-2 font-bold">History</p>
              <ol className="space-y-2 border-l-2 border-cq-line pl-3" data-testid="details-history">
                {d.history.map((h, i) => (
                  <li key={i}>
                    <p className="font-semibold">{ACTION_NAME[h.action] || h.action}</p>
                    <p className="text-xs text-cq-muted">{fmtDateTime(h.at)} · by {h.actor_label || "—"}{h.note ? ` · ${h.note}` : ""}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function WalkinDialog({ open, doctor, call, scope, onClose, onAdded }) {
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  useEffect(() => { if (open) { setName(""); setMobile(""); setResult(null); } }, [open]);
  const submit = async () => {
    setBusy(true);
    try {
      const r = await call("post", "/staff/walkins", { data: { doctor_id: doctor.id, patient_name: name, mobile: mobile || null }, params: scope });
      setResult(r);
      onAdded();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const link = result && `${window.location.origin}/s/${result.access_token}`;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md rounded-3xl" data-testid="walkin-dialog">
        <DialogHeader>
          <DialogTitle>Add walk-in · {doctor?.name}</DialogTitle>
          <DialogDescription>The patient is checked in and gets the next token.</DialogDescription>
        </DialogHeader>
        {result ? (
          <div className="space-y-3 text-center">
            <p className="text-sm text-cq-muted">Token for {result.first_name}</p>
            <p className="font-mono text-5xl font-extrabold text-cq-accent" data-testid="walkin-token">{result.token}</p>
            <p className="text-xs text-cq-muted">Reference {result.ref_code}. Share the status link so they can track the queue (in-app only, no SMS).</p>
            <ActBtn className="w-full" data-testid="walkin-copy-link" onClick={() => navigator.clipboard.writeText(link).then(() => toast.success("Link copied"), () => toast.message(link))}>
              <Copy className="h-4 w-4" /> Copy status link
            </ActBtn>
            <ActBtn variant="dark" className="w-full" data-testid="walkin-done" onClick={onClose}>Done</ActBtn>
          </div>
        ) : (
          <div className="space-y-3">
            <label className="block space-y-1"><span className="text-sm font-semibold">Patient name</span>
              <input data-testid="walkin-name-input" className={inputCls} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="block space-y-1"><span className="text-sm font-semibold">Mobile (optional)</span>
              <input data-testid="walkin-mobile-input" className={inputCls} inputMode="numeric" maxLength={14} value={mobile} onChange={(e) => setMobile(e.target.value)} />
            </label>
            <ActBtn variant="primary" className="h-12 w-full text-base" data-testid="walkin-submit" disabled={busy || !name.trim()} onClick={submit}>Add & give token</ActBtn>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function CheckInDialog({ open, list, onClose, onCheckIn, onWalkin }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md rounded-3xl" data-testid="checkin-dialog">
        <DialogHeader>
          <DialogTitle>Check in a patient</DialogTitle>
          <DialogDescription>Confirmed appointments for today. Checking in gives a queue token.</DialogDescription>
        </DialogHeader>
        <div className="max-h-72 space-y-2 overflow-y-auto">
          {list.length === 0 && <p className="text-sm text-cq-muted">No confirmed appointments left to check in.</p>}
          {list.map((a) => (
            <div key={a.id} className="flex items-center justify-between rounded-xl border border-cq-line p-3">
              <span><span className="font-bold">{a.first_name}</span> <span className="text-sm text-cq-muted">· {fmtTime(a.slot_time)}</span></span>
              <ActBtn variant="primary" data-testid={`checkin-dialog-${a.id}`} onClick={() => onCheckIn(a)}>Check in</ActBtn>
            </div>
          ))}
        </div>
        <ActBtn className="h-12 w-full" data-testid="checkin-dialog-walkin" onClick={onWalkin}>+ Add walk-in instead</ActBtn>
      </DialogContent>
    </Dialog>
  );
}
