import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Pause, Play, RefreshCw, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { errMsg, usePolling } from "@/lib/api";
import { fmtClock, fmtDate } from "@/lib/format";
import { useMe } from "@/components/cq/StaffLayout";
import { DemoBadge } from "@/components/cq/PublicLayout";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ApptCard, { ActBtn } from "@/pages/staff/ApptCard";
import { CheckInDialog, DetailsDialog, SlotDialog, WalkinDialog } from "@/pages/staff/StaffDialogs";

function DurationEditor({ doctor, onSave }) {
  const [v, setV] = useState(doctor.avg_consult_minutes ?? "");
  useEffect(() => { setV(doctor.avg_consult_minutes ?? ""); }, [doctor.id, doctor.avg_consult_minutes]);
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="text-cq-muted">Avg. consultation</span>
      <input data-testid="duration-input" type="number" min={1} max={120} value={v} onChange={(e) => setV(e.target.value)} placeholder="—"
        className="h-9 w-16 rounded-lg border border-cq-line px-2 text-center" />
      <span className="text-cq-muted">min</span>
      <ActBtn data-testid="duration-save" className="h-9" onClick={() => onSave(v === "" ? null : Number(v))}>Save</ActBtn>
    </div>
  );
}

function QueueHero({ busy, current, waiting, paused, doctor, onComplete, onNext, onSaveDuration }) {
  return (
    <section className="grid gap-4 rounded-3xl bg-cq-ink p-5 text-white md:grid-cols-[1.2fr_1fr]" data-testid="queue-hero">
      <div className="space-y-2">
        <p className="text-sm font-semibold text-white/60">Now with {doctor.name}</p>
        <p className="font-mono text-6xl font-extrabold tracking-tight" data-testid="now-serving-token">{current?.token || "—"}</p>
        <p className="text-lg font-semibold" data-testid="now-serving-name">{current ? current.first_name : "No one with the doctor"}</p>
        {paused && <p className="inline-flex rounded-full bg-amber-400 px-3 py-1 text-sm font-bold text-cq-ink" data-testid="hero-paused">Queue paused</p>}
      </div>
      <div className="flex flex-col justify-between gap-4 rounded-2xl bg-white p-4 text-cq-ink">
        <div className="flex items-end justify-between">
          <div><p className="text-xs font-semibold text-cq-muted">Waiting</p><p className="text-3xl font-extrabold" data-testid="waiting-count">{waiting.length}</p></div>
          <div className="text-right"><p className="text-xs font-semibold text-cq-muted">Next up</p><p className="font-mono text-2xl font-extrabold" data-testid="next-up-token">{waiting[0]?.token || "—"}</p></div>
        </div>
        <DurationEditor doctor={doctor} onSave={onSaveDuration} />
        <div className="hidden gap-2 md:flex">
          <ActBtn className="h-12 flex-1" data-testid="hero-complete-button" disabled={busy || !current} onClick={onComplete}>Complete visit</ActBtn>
          <ActBtn variant="primary" className="h-12 flex-1" data-testid="hero-next-button" disabled={busy || paused || (!current && !waiting.length)} onClick={onNext}>Next patient</ActBtn>
        </div>
      </div>
    </section>
  );
}

const List = ({ items, empty, render }) => (
  <div className="space-y-2">{items.length ? items.map(render) : <p className="rounded-2xl border border-dashed border-cq-line bg-white p-5 text-center text-sm text-cq-muted">{empty}</p>}</div>
);

function useBoardGroups(board, doctorId) {
  return useMemo(() => {
    if (!board) return null;
    const mine = board.appointments.filter((a) => a.doctor_id === doctorId);
    const bySlot = (a, b) => (a.slot_time || "").localeCompare(b.slot_time || "");
    return {
      requests: board.pending_requests.filter((a) => a.doctor_id === doctorId),
      confirmed: mine.filter((a) => a.status === "confirmed").sort(bySlot),
      waiting: mine.filter((a) => a.status === "checked_in").sort((a, b) => a.queue_order - b.queue_order),
      current: mine.find((a) => a.status === "in_consultation"),
      walkins: mine.filter((a) => a.kind === "walkin"),
      done: mine.filter((a) => ["completed", "no_show", "declined"].includes(a.status)).sort((a, b) => (b.updated_at || "").localeCompare(a.updated_at || "")),
    };
  }, [board, doctorId]);
}

export default function StaffDashboard() {
  const { me, call } = useMe();
  const isAdmin = me.role === "admin";
  const [clinics, setClinics] = useState([]);
  const [clinicId, setClinicId] = useState(() => (isAdmin ? localStorage.getItem("cq_admin_clinic") || "" : me.clinic_id));
  const [date, setDate] = useState("");
  const [board, setBoard] = useState(null);
  const [err, setErr] = useState(null);
  const [doctorId, setDoctorId] = useState("");
  const [slotDlg, setSlotDlg] = useState(null);
  const [details, setDetails] = useState(null);
  const [walkin, setWalkin] = useState(false);
  const [checkin, setCheckin] = useState(false);
  const [tab, setTab] = useState("requests");
  const [qBusy, setQBusy] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    call("get", "/admin/clinics").then((cs) => {
      setClinics(cs);
      setClinicId((cur) => (cs.some((c) => c.id === cur) ? cur : cs[0]?.id || ""));
    }).catch((e) => setErr(errMsg(e)));
  }, [isAdmin, call]);
  useEffect(() => { if (isAdmin && clinicId) localStorage.setItem("cq_admin_clinic", clinicId); }, [isAdmin, clinicId]);

  const scope = useMemo(() => (isAdmin ? { clinic_id: clinicId } : {}), [isAdmin, clinicId]);
  const load = useCallback(async () => {
    if (isAdmin && !clinicId) return;
    try {
      const b = await call("get", "/staff/board", { params: { ...scope, ...(date ? { date } : {}) } });
      setBoard(b);
      setErr(null);
      setDoctorId((cur) => (b.doctors.some((d) => d.id === cur) ? cur : (b.doctors.find((d) => d.active) || b.doctors[0])?.id || ""));
    } catch (e) {
      setErr(errMsg(e));
    }
  }, [call, scope, date, isAdmin, clinicId]);
  usePolling(load, 15000);

  const g = useBoardGroups(board, doctorId);
  const doctor = board?.doctors.find((d) => d.id === doctorId);
  const isToday = board && board.date === board.today;

  const run = async (fn, ok) => {
    try {
      const r = await fn();
      if (ok) toast.success(typeof ok === "function" ? ok(r) : ok);
      return r;
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      load();
    }
  };
  const post = (url, data) => call("post", url, { data, params: scope });
  const action = (a, act, extra = {}, ok) => run(() => post(`/staff/appointments/${a.id}/action`, { action: act, ...extra }), ok);
  const sure = (msg) => window.confirm(msg);

  const queueAct = async (fn, ok) => {
    if (qBusy) return;
    setQBusy(true);
    try { await run(fn, ok); } finally { setQBusy(false); }
  };
  const next = () => queueAct(() => post("/staff/queue/next", { doctor_id: doctorId, current_id: g.current?.id || null }), (r) => (r.called ? `Calling ${r.called.token} · ${r.called.first_name}` : `Completed ${r.completed}. No one else waiting.`));
  const complete = () => queueAct(() => post("/staff/queue/complete", { doctor_id: doctorId }), (r) => `Visit ${r.completed} completed`);
  const togglePause = () => run(() => post("/staff/queue/pause", { paused: !board.clinic.queue_paused }), (r) => (r.queue_paused ? "Queue paused" : "Queue resumed"));
  const saveDuration = (minutes) => run(() => call("patch", `/staff/doctors/${doctorId}/duration`, { data: { minutes }, params: scope }), "Consultation time saved");

  if (err && !board) return <p className="rounded-2xl bg-red-50 p-4 text-red-800" data-testid="board-error">{err}</p>;
  if (!board || !g) return <p className="text-cq-muted">Loading board…</p>;
  const c = board.clinic;

  const tabs = [
    ["requests", "Requests", g.requests.length],
    ["confirmed", "Confirmed", g.confirmed.length],
    ["waiting", "Waiting", g.waiting.length],
    ["walkins", "Walk-ins", g.walkins.length],
    ["done", "Done", g.done.length],
  ];

  return (
    <div className="space-y-5" data-testid="staff-dashboard">
      <section className="flex flex-col gap-4 rounded-3xl border border-cq-line bg-white p-5 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1">
          {isAdmin ? (
            <Select value={clinicId} onValueChange={(v) => { setBoard(null); setClinicId(v); }}>
              <SelectTrigger data-testid="admin-clinic-select" className="h-11 w-full rounded-xl md:w-80"><SelectValue placeholder="Choose clinic" /></SelectTrigger>
              <SelectContent>{clinics.map((x) => <SelectItem key={x.id} value={x.id}>{x.name} · {x.area}{x.active ? "" : " (inactive)"}</SelectItem>)}</SelectContent>
            </Select>
          ) : (
            <h1 className="text-2xl font-extrabold" data-testid="staff-clinic-name">{c.name}</h1>
          )}
          <p className="flex flex-wrap items-center gap-2 text-sm text-cq-muted">
            {c.area} <DemoBadge show={c.is_demo} /> ·
            <span data-testid="board-last-updated">Last updated {fmtClock(board.server_time)}</span>
            <span>· auto-refresh every 15 s</span>
            <button data-testid="board-refresh" onClick={load} aria-label="Refresh"><RefreshCw className="h-4 w-4" /></button>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input type="date" data-testid="board-date" className="h-11 rounded-xl border border-cq-line px-3" value={date || board.today} onChange={(e) => setDate(e.target.value === board.today ? "" : e.target.value)} />
          <ActBtn data-testid="queue-pause-toggle" variant={c.queue_paused ? "primary" : "ghost"} className="h-11" onClick={togglePause}>
            {c.queue_paused ? <><Play className="h-4 w-4" /> Resume queue</> : <><Pause className="h-4 w-4" /> Pause queue</>}
          </ActBtn>
        </div>
      </section>

      <div className="cq-scroll flex gap-2 overflow-x-auto" data-testid="doctor-chips">
        {board.doctors.map((d) => {
          const pending = board.pending_requests.filter((a) => a.doctor_id === d.id).length;
          return (
            <button key={d.id} data-testid={`doctor-chip-${d.id}`} onClick={() => setDoctorId(d.id)}
              className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold ${d.id === doctorId ? "border-cq-ink bg-cq-ink text-white" : "border-cq-line bg-white"} ${d.active ? "" : "opacity-50"}`}>
              {d.name}{pending ? <span className="ml-2 rounded-full bg-cq-accent px-1.5 text-xs text-white">{pending}</span> : null}
            </button>
          );
        })}
        {!board.doctors.length && <p className="text-sm text-cq-muted">No doctors in this clinic yet.</p>}
      </div>

      {doctor && isToday && (
        <QueueHero busy={qBusy} current={g.current} waiting={g.waiting} paused={c.queue_paused} doctor={doctor} onComplete={complete} onNext={next} onSaveDuration={saveDuration} />
      )}
      {!isToday && <p className="rounded-2xl bg-cq-sand p-3 text-sm" data-testid="not-today-note">Viewing {fmtDate(board.date)}. Queue actions work only for today.</p>}

      {doctor && (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="cq-scroll h-auto w-full justify-start gap-1 overflow-x-auto rounded-2xl bg-white p-1">
            {tabs.map(([k, l, n]) => (
              <TabsTrigger key={k} value={k} data-testid={`tab-${k}`} className="rounded-xl px-4 py-2 data-[state=active]:bg-cq-ink data-[state=active]:text-white">
                {l} <span className="ml-1.5 text-xs opacity-70">{n}</span>
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="requests">
            <p className="mb-2 text-xs text-cq-muted">All pending requests for this doctor (today and upcoming days).</p>
            <List items={g.requests} empty="No requests waiting for confirmation." render={(a) => (
              <ApptCard key={a.id} a={a} showDate onDetails={setDetails} actions={[
                { label: "Confirm", variant: "primary", testid: `confirm-${a.id}`, onClick: () => setSlotDlg({ appt: a, mode: "confirm" }) },
                { label: "Decline", variant: "danger", testid: `decline-${a.id}`, onClick: () => sure(`Decline ${a.first_name}'s request?`) && action(a, "decline", {}, "Request declined") },
                { label: "Delete", variant: "danger", testid: `delete-${a.id}`, onClick: () => sure("Delete this mistaken request? Its history is kept, contact details are removed.") && run(() => call("delete", `/staff/appointments/${a.id}`, { params: scope }), "Request deleted") },
              ]} />
            )} />
          </TabsContent>
          <TabsContent value="confirmed">
            <List items={g.confirmed} empty="No confirmed appointments for this day." render={(a) => (
              <ApptCard key={a.id} a={a} onDetails={setDetails} actions={[
                { label: "Check in", variant: "primary", testid: `checkin-${a.id}`, disabled: !isToday, onClick: () => action(a, "check_in", {}, (r) => `Checked in · token ${r.token}`) },
                { label: "Change slot", testid: `reschedule-${a.id}`, onClick: () => setSlotDlg({ appt: a, mode: "reschedule" }) },
                { label: "No-show", variant: "danger", testid: `noshow-${a.id}`, onClick: () => sure(`Mark ${a.first_name} as no-show?`) && action(a, "no_show", {}, "Marked no-show") },
                { label: "Decline", variant: "danger", testid: `decline-confirmed-${a.id}`, onClick: () => sure(`Decline ${a.first_name}'s appointment?`) && action(a, "decline", {}, "Declined") },
              ]} />
            )} />
          </TabsContent>
          <TabsContent value="waiting">
            <List items={g.waiting} empty="No one is waiting." render={(a, i) => (
              <ApptCard key={a.id} a={a} onDetails={setDetails} actions={[
                { label: "Call in", variant: "primary", testid: `start-${a.id}`, disabled: !!g.current || c.queue_paused, onClick: () => action(a, "start", {}, `Calling ${a.token}`) },
                { label: <ArrowUp className="h-4 w-4" />, aria: "Move up", testid: `move-up-${a.id}`, disabled: i === 0, onClick: () => run(() => post("/staff/queue/move", { appointment_id: a.id, direction: "up" })) },
                { label: <ArrowDown className="h-4 w-4" />, aria: "Move down", testid: `move-down-${a.id}`, disabled: i === g.waiting.length - 1, onClick: () => run(() => post("/staff/queue/move", { appointment_id: a.id, direction: "down" })) },
                { label: "No-show", variant: "danger", testid: `noshow-waiting-${a.id}`, onClick: () => sure(`Mark ${a.token} as no-show?`) && action(a, "no_show", {}, "Marked no-show") },
              ]} />
            )} />
          </TabsContent>
          <TabsContent value="walkins">
            {isToday && <ActBtn variant="dark" className="mb-3 h-11" data-testid="add-walkin-button" onClick={() => setWalkin(true)}><UserPlus className="h-4 w-4" /> Add walk-in</ActBtn>}
            <List items={g.walkins} empty="No walk-ins yet." render={(a) => <ApptCard key={a.id} a={a} onDetails={setDetails} />} />
          </TabsContent>
          <TabsContent value="done">
            <List items={g.done} empty="Nothing completed yet." render={(a) => <ApptCard key={a.id} a={a} onDetails={setDetails} />} />
          </TabsContent>
        </Tabs>
      )}

      <p className="rounded-2xl bg-cq-sand p-3 text-sm" data-testid="staff-in-app-notice">Notifications are in-app only. No SMS or WhatsApp is sent. Patients track their status with their private link or reference code.</p>

      {doctor && isToday && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-cq-line bg-white/95 p-3 backdrop-blur" data-testid="staff-action-bar">
          <div className="mx-auto grid max-w-6xl grid-cols-3 gap-2">
            <ActBtn className="h-14 text-base" data-testid="bar-checkin-button" onClick={() => setCheckin(true)}>Check in</ActBtn>
            <ActBtn variant="primary" className="h-14 text-base" data-testid="bar-next-button" disabled={qBusy || c.queue_paused || (!g.current && !g.waiting.length)} onClick={next}>Next patient</ActBtn>
            <ActBtn variant="dark" className="h-14 text-base" data-testid="bar-complete-button" disabled={qBusy || !g.current} onClick={complete}>Complete visit</ActBtn>
          </div>
        </div>
      )}

      <SlotDialog appt={slotDlg?.appt} mode={slotDlg?.mode} today={board.today} onClose={() => setSlotDlg(null)}
        onSubmit={async (body) => { const r = await run(() => post(`/staff/appointments/${slotDlg.appt.id}/action`, body), body.action === "confirm" ? "Appointment confirmed" : "Slot changed"); if (r) setSlotDlg(null); }} />
      <DetailsDialog appt={details} call={call} scope={scope} onClose={() => setDetails(null)} />
      <WalkinDialog open={walkin} doctor={doctor} call={call} scope={scope} onClose={() => setWalkin(false)} onAdded={load} />
      <CheckInDialog open={checkin} list={g.confirmed} onClose={() => setCheckin(false)}
        onCheckIn={(a) => action(a, "check_in", {}, (r) => `Checked in · token ${r.token}`)} onWalkin={() => { setCheckin(false); setWalkin(true); }} />
    </div>
  );
}
