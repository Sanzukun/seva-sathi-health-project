import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { errMsg } from "@/lib/api";
import { DAY_NAMES, fmtDays, fmtTime } from "@/lib/format";
import { DemoBadge } from "@/components/cq/PublicLayout";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ActBtn } from "@/pages/staff/ApptCard";

export const AREAS = ["Asansol", "Kulti", "Barakar"];
export const inputCls = "h-11 w-full rounded-xl border-2 border-cq-line bg-white px-3 text-sm outline-none focus:border-cq-accent";

export const F = ({ label, children, hint }) => (
  <label className="block space-y-1">
    <span className="text-sm font-semibold">{label}</span>
    {children}
    {hint && <span className="block text-xs text-cq-muted">{hint}</span>}
  </label>
);

export const Pick = ({ value, onChange, options, testid, placeholder }) => (
  <Select value={value || undefined} onValueChange={onChange}>
    <SelectTrigger data-testid={testid} className="h-11 rounded-xl"><SelectValue placeholder={placeholder} /></SelectTrigger>
    <SelectContent>{options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
  </Select>
);

export const ActiveBadge = ({ active }) => (
  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${active ? "bg-emerald-50 text-emerald-800" : "bg-stone-200 text-stone-600"}`}>{active ? "Active" : "Inactive"}</span>
);

export function useList(call, url) {
  const [list, setList] = useState([]);
  const load = useCallback(() => call("get", url).then(setList).catch((e) => toast.error(errMsg(e))), [call, url]);
  useEffect(() => { load(); }, [load]);
  return [list, load];
}

function ClinicForm({ value, onSave, onClose }) {
  const [f, setF] = useState(value);
  useEffect(() => { setF(value); }, [value]);
  if (!f) return null;
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });
  return (
    <Dialog open={!!value} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto rounded-3xl" data-testid="clinic-form">
        <DialogHeader><DialogTitle>{f.id ? "Edit clinic" : "Add clinic"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <F label="Clinic name"><input data-testid="clinic-name-input" className={inputCls} value={f.name} onChange={set("name")} /></F>
          <F label="Area"><Pick testid="clinic-area-select" value={f.area} onChange={set("area")} options={AREAS.map((a) => [a, a])} placeholder="Choose area" /></F>
          <F label="Branch / locality (optional)" hint="Shown to patients next to the area, e.g. Kulti Sec."><input data-testid="clinic-branch-input" className={inputCls} value={f.branch || ""} onChange={set("branch")} /></F>
          <F label="Full address"><textarea data-testid="clinic-address-input" rows={2} className={`${inputCls} h-auto py-2`} value={f.address} onChange={set("address")} /></F>
          <F label="Contact phone" hint="Shown to patients with a Call clinic button."><input data-testid="clinic-phone-input" className={inputCls} value={f.phone || ""} onChange={set("phone")} /></F>
          <F label="Token letter" hint="Queue tokens look like A014."><input data-testid="clinic-prefix-input" maxLength={1} className={`${inputCls} w-20 uppercase`} value={f.token_prefix} onChange={(e) => setF({ ...f, token_prefix: e.target.value.toUpperCase() })} /></F>
          <label className="flex items-center justify-between rounded-xl bg-cq-cream p-3 text-sm font-semibold">
            Active (visible to patients) <Switch data-testid="clinic-active-switch" checked={f.active} onCheckedChange={set("active")} />
          </label>
          <ActBtn variant="primary" className="h-12 w-full" data-testid="clinic-save-button" onClick={() => onSave(f)}>Save clinic</ActBtn>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ClinicsTab({ call }) {
  const [list, load] = useList(call, "/admin/clinics");
  const [edit, setEdit] = useState(null);
  const save = async (f) => {
    const body = { name: f.name, area: f.area, branch: f.branch?.trim() || null, address: f.address, phone: f.phone || null, token_prefix: f.token_prefix || "A", active: f.active };
    try {
      await (f.id ? call("put", `/admin/clinics/${f.id}`, { data: body }) : call("post", "/admin/clinics", { data: body }));
      toast.success("Clinic saved");
      setEdit(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <div className="space-y-3">
      <ActBtn variant="primary" className="h-11" data-testid="add-clinic-button" onClick={() => setEdit({ name: "", area: "Asansol", address: "", phone: "", token_prefix: "A", active: true })}><Plus className="h-4 w-4" /> Add clinic</ActBtn>
      <div className="grid gap-3 md:grid-cols-2">
        {list.map((c) => (
          <article key={c.id} data-testid={`admin-clinic-${c.id}`} className="space-y-2 rounded-2xl border border-cq-line bg-white p-4">
            <div className="flex flex-wrap items-center gap-2"><h3 className="font-bold">{c.name}</h3><DemoBadge show={c.is_demo} /><ActiveBadge active={c.active} /></div>
            <p className="text-sm text-cq-muted">{c.branch ? `${c.branch} · ` : ""}{c.area} · token {c.token_prefix || "A"} · {c.doctor_count} doctors</p>
            <p className="text-sm">{c.address}</p>
            <p className="text-sm">{c.phone || "No phone"}</p>
            <ActBtn data-testid={`edit-clinic-${c.id}`} onClick={() => setEdit(c)}>Edit</ActBtn>
          </article>
        ))}
      </div>
      <ClinicForm value={edit} onSave={save} onClose={() => setEdit(null)} />
    </div>
  );
}

function HoursEditor({ hours, onChange }) {
  const upd = (i, patch) => onChange(hours.map((h, j) => (j === i ? { ...h, ...patch } : h)));
  return (
    <div className="space-y-2" data-testid="hours-editor">
      {hours.map((h, i) => (
        <div key={i} className="space-y-2 rounded-xl border border-cq-line p-3">
          <div className="flex flex-wrap gap-1">
            {DAY_NAMES.map((d, di) => {
              const on = h.days.includes(di);
              return (
                <button key={d} type="button" data-testid={`hours-${i}-day-${di}`} onClick={() => upd(i, { days: on ? h.days.filter((x) => x !== di) : [...h.days, di] })}
                  className={`rounded-lg px-2 py-1 text-xs font-bold ${on ? "bg-cq-ink text-white" : "bg-cq-sand"}`}>{d}</button>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            <input type="time" data-testid={`hours-${i}-start`} className={inputCls} value={h.start} onChange={(e) => upd(i, { start: e.target.value })} />
            <span>to</span>
            <input type="time" data-testid={`hours-${i}-end`} className={inputCls} value={h.end} onChange={(e) => upd(i, { end: e.target.value })} />
            <button type="button" aria-label="Remove session" data-testid={`hours-${i}-remove`} onClick={() => onChange(hours.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4 text-red-600" /></button>
          </div>
        </div>
      ))}
      <ActBtn type="button" data-testid="hours-add" onClick={() => onChange([...hours, { days: [0, 1, 2, 3, 4, 5], start: "10:00", end: "13:00" }])}><Plus className="h-4 w-4" /> Add session</ActBtn>
    </div>
  );
}

function DoctorForm({ value, clinics, specialties, onSave, onClose }) {
  const [f, setF] = useState(value);
  useEffect(() => { setF(value); }, [value]);
  if (!f) return null;
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });
  return (
    <Dialog open={!!value} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto rounded-3xl" data-testid="doctor-form">
        <DialogHeader><DialogTitle>{f.id ? "Edit doctor" : "Add doctor"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <F label="Clinic"><Pick testid="doctor-clinic-select" value={f.clinic_id} onChange={set("clinic_id")} options={clinics.map((c) => [c.id, `${c.name} · ${c.area}`])} placeholder="Choose clinic" /></F>
          <F label="Doctor name"><input data-testid="doctor-name-input" className={inputCls} value={f.name} onChange={set("name")} /></F>
          <F label="Specialty"><Pick testid="doctor-specialty-select" value={f.specialty} onChange={set("specialty")} options={specialties.filter((s) => s.active || s.name === f.specialty).map((s) => [s.name, s.name])} placeholder="Choose specialty" /></F>
          <F label="Qualification (optional)"><input data-testid="doctor-qualification-input" className={inputCls} value={f.qualification || ""} onChange={set("qualification")} /></F>
          <F label="Photo link (optional)" hint="Paste an https:// image link to replace the photo.">
            <div className="flex items-center gap-3">
              {f.photo_url && <img src={f.photo_url} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover object-top" />}
              <input data-testid="doctor-photo-input" className={inputCls} value={f.photo_url || ""} onChange={set("photo_url")} placeholder="https://…" />
            </div>
          </F>
          <F label="Schedule shown to patients (optional)" hint="e.g. 'Every Saturday · 6:00 PM'. If set, patients see this text above the bookable hours. Update it when you change hours.">
            <input data-testid="doctor-schedule-input" className={inputCls} maxLength={200} value={f.schedule_note || ""} onChange={set("schedule_note")} />
          </F>
          <div className="grid grid-cols-2 gap-3">
            <F label="Fee (₹)"><input type="number" min={0} data-testid="doctor-fee-input" className={inputCls} value={f.fee ?? ""} onChange={set("fee")} /></F>
            <F label="Slot length"><Pick testid="doctor-slot-select" value={String(f.slot_minutes)} onChange={(v) => setF({ ...f, slot_minutes: Number(v) })} options={["10", "15", "20", "30"].map((v) => [v, `${v} min`])} /></F>
            <F label="Patients per slot"><input type="number" min={1} max={50} data-testid="doctor-capacity-input" className={inputCls} value={f.slot_capacity} onChange={set("slot_capacity")} /></F>
            <F label="Avg. visit (min)" hint="Leave empty to hide wait estimates."><input type="number" min={1} max={120} data-testid="doctor-avg-input" className={inputCls} value={f.avg_consult_minutes ?? ""} onChange={set("avg_consult_minutes")} /></F>
          </div>
          <F label="Bookable hours" hint="Online requests open only when hours are set. Leave empty if exact times aren't confirmed."><HoursEditor hours={f.hours} onChange={(hours) => setF({ ...f, hours })} /></F>
          <label className="flex items-center justify-between rounded-xl bg-cq-cream p-3 text-sm font-semibold">
            Active (accepting requests) <Switch data-testid="doctor-active-switch" checked={f.active} onCheckedChange={set("active")} />
          </label>
          <ActBtn variant="primary" className="h-12 w-full" data-testid="doctor-save-button" onClick={() => onSave(f)}>Save doctor</ActBtn>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function DoctorsTab({ call }) {
  const [clinics] = useList(call, "/admin/clinics");
  const [specialties] = useList(call, "/admin/specialties");
  const [list, load] = useList(call, "/admin/doctors");
  const [filter, setFilter] = useState("all");
  const [edit, setEdit] = useState(null);
  const cname = (id) => clinics.find((c) => c.id === id)?.name || "—";
  const save = async (f) => {
    const num = (v) => (v === "" || v == null ? null : Number(v));
    const body = { clinic_id: f.clinic_id, name: f.name, specialty: f.specialty, qualification: f.qualification || null, fee: num(f.fee),
      hours: f.hours, slot_minutes: Number(f.slot_minutes), slot_capacity: Number(f.slot_capacity), avg_consult_minutes: num(f.avg_consult_minutes), photo_url: f.photo_url?.trim() || null, schedule_note: f.schedule_note?.trim() || null, active: f.active };
    try {
      await (f.id ? call("put", `/admin/doctors/${f.id}`, { data: body }) : call("post", "/admin/doctors", { data: body }));
      toast.success("Doctor saved");
      setEdit(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const shown = list.filter((d) => filter === "all" || d.clinic_id === filter);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <ActBtn variant="primary" className="h-11" data-testid="add-doctor-button" onClick={() => setEdit({ clinic_id: clinics[0]?.id, name: "", specialty: "General Physician", qualification: "", fee: "", hours: [{ days: [0, 1, 2, 3, 4, 5], start: "10:00", end: "13:00" }], slot_minutes: 15, slot_capacity: 1, avg_consult_minutes: "", active: true })}>
          <Plus className="h-4 w-4" /> Add doctor
        </ActBtn>
        <div className="w-64"><Pick testid="doctor-filter-clinic" value={filter} onChange={setFilter} options={[["all", "All clinics"], ...clinics.map((c) => [c.id, c.name])]} /></div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {shown.map((d) => (
          <article key={d.id} data-testid={`admin-doctor-${d.id}`} className="space-y-1.5 rounded-2xl border border-cq-line bg-white p-4">
            <div className="flex flex-wrap items-center gap-2">{d.photo_url && <img src={d.photo_url} alt="" className="h-10 w-10 rounded-lg object-cover object-top" />}<h3 className="font-bold">{d.name}</h3><DemoBadge show={d.is_demo} /><ActiveBadge active={d.active} /></div>
            <p className="text-sm text-cq-accent">{d.specialty} · {d.fee != null ? `₹${d.fee}` : "fee not set"}</p>
            <p className="text-sm text-cq-muted">{cname(d.clinic_id)}</p>
            {d.schedule_note && <p className="text-xs font-semibold">{d.schedule_note}</p>}
            <p className="text-xs text-cq-muted">{d.hours.map((h) => `${fmtDays(h.days)} ${fmtTime(h.start)}–${fmtTime(h.end)}`).join(" · ") || "No bookable hours set"}</p>
            <p className="text-xs text-cq-muted">{d.slot_minutes}-min slots · {d.slot_capacity} per slot · avg visit {d.avg_consult_minutes ? `${d.avg_consult_minutes} min` : "not set"}</p>
            <ActBtn data-testid={`edit-doctor-${d.id}`} onClick={() => setEdit({ ...d })}>Edit</ActBtn>
          </article>
        ))}
      </div>
      <DoctorForm value={edit} clinics={clinics} specialties={specialties} onSave={save} onClose={() => setEdit(null)} />
    </div>
  );
}
