import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { errMsg } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { ActBtn } from "@/pages/staff/ApptCard";
import { F, Pick, inputCls, useList } from "@/pages/admin/ClinicDoctorTabs";

function UserRow({ u, roles, clinics, call, onSaved }) {
  const [role, setRole] = useState(u.role);
  const [clinicId, setClinicId] = useState(u.clinic_id || "");
  const save = async () => {
    try {
      await call("patch", `/users/${u.user_id}/role`, { data: { role, clinic_id: role === "staff" ? clinicId : null } });
      toast.success("Access updated");
      onSaved();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <div data-testid={`user-row-${u.user_id}`} className="flex flex-col gap-2 rounded-2xl border border-cq-line bg-white p-4 md:flex-row md:items-center">
      <div className="flex-1"><p className="font-semibold">{u.name || u.email}</p><p className="text-xs text-cq-muted">{u.email}</p></div>
      <div className="w-40"><Pick testid={`user-role-${u.user_id}`} value={role} onChange={setRole} options={roles.map((r) => [r, r === "pending" ? "No access" : r])} /></div>
      {role === "staff" && <div className="w-56"><Pick testid={`user-clinic-${u.user_id}`} value={clinicId} onChange={setClinicId} options={clinics.map((c) => [c.id, c.name])} placeholder="Clinic" /></div>}
      <ActBtn variant="dark" data-testid={`user-save-${u.user_id}`} onClick={save}>Save</ActBtn>
    </div>
  );
}

export function StaffTab({ call }) {
  const [clinics] = useList(call, "/admin/clinics");
  const [invites, loadInvites] = useList(call, "/admin/staff-invites");
  const [users, setUsers] = useState({ roles: [], users: [] });
  const [email, setEmail] = useState("");
  const [clinicId, setClinicId] = useState("");
  const loadUsers = useCallback(() => call("get", "/users").then(setUsers).catch((e) => toast.error(errMsg(e))), [call]);
  useEffect(() => { loadUsers(); }, [loadUsers]);
  const cname = (id) => clinics.find((c) => c.id === id)?.name || "—";
  const add = async () => {
    try {
      const r = await call("post", "/admin/staff-invites", { data: { email, clinic_id: clinicId } });
      toast.success(r.applied ? "Access given to existing account" : "Saved. Access starts when they sign in with Google using this email.");
      setEmail("");
      loadInvites();
      loadUsers();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const remove = (em) => call("delete", `/admin/staff-invites/${encodeURIComponent(em)}`).then(loadInvites).catch((e) => toast.error(errMsg(e)));
  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-3xl border border-cq-line bg-white p-5">
        <h3 className="font-bold">Give a staff member access</h3>
        <p className="text-sm text-cq-muted">Enter the Google email they will sign in with and their clinic. They can only see and change that clinic's data.</p>
        <div className="grid gap-3 md:grid-cols-[1fr_16rem_auto] md:items-end">
          <F label="Email"><input data-testid="invite-email-input" className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@gmail.com" /></F>
          <F label="Clinic"><Pick testid="invite-clinic-select" value={clinicId} onChange={setClinicId} options={clinics.map((c) => [c.id, `${c.name} · ${c.area}`])} placeholder="Choose clinic" /></F>
          <ActBtn variant="primary" className="h-11" data-testid="invite-submit-button" disabled={!email || !clinicId} onClick={add}>Give access</ActBtn>
        </div>
        {invites.length > 0 && (
          <ul className="space-y-1 text-sm" data-testid="invite-list">
            {invites.map((i) => (
              <li key={i.email} className="flex items-center justify-between rounded-xl bg-cq-cream px-3 py-2">
                <span>{i.email} → {cname(i.clinic_id)} <span className="text-cq-muted">(not signed in yet)</span></span>
                <button data-testid={`invite-remove-${i.email}`} className="font-semibold text-red-700" onClick={() => remove(i.email)}>Remove</button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="space-y-2">
        <h3 className="font-bold">Signed-in accounts</h3>
        {users.users.map((u) => <UserRow key={`${u.user_id}-${u.role}-${u.clinic_id}`} u={u} roles={users.roles} clinics={clinics} call={call} onSaved={loadUsers} />)}
      </section>
    </div>
  );
}

export function SpecialtiesTab({ call }) {
  const [list, load] = useList(call, "/admin/specialties");
  const [name, setName] = useState("");
  const add = () => call("post", "/admin/specialties", { data: { name } }).then(() => { setName(""); load(); }).catch((e) => toast.error(errMsg(e)));
  const toggle = (s) => call("put", `/admin/specialties/${encodeURIComponent(s.name)}`, { data: { name: s.name, active: !s.active } }).then(load).catch((e) => toast.error(errMsg(e)));
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input data-testid="specialty-name-input" className={`${inputCls} max-w-xs`} value={name} onChange={(e) => setName(e.target.value)} placeholder="New specialty" />
        <ActBtn variant="primary" className="h-11" data-testid="specialty-add-button" disabled={name.trim().length < 2} onClick={add}>Add</ActBtn>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
        {list.map((s) => (
          <label key={s.name} className="flex items-center justify-between rounded-xl border border-cq-line bg-white p-3 text-sm font-semibold">
            {s.name} <Switch data-testid={`specialty-toggle-${s.name.toLowerCase().replace(/\s+/g, "-")}`} checked={s.active} onCheckedChange={() => toggle(s)} />
          </label>
        ))}
      </div>
    </div>
  );
}

export function DemoTab({ call }) {
  const [counts, setCounts] = useState(null);
  const load = useCallback(() => call("get", "/admin/demo-data").then(setCounts).catch((e) => toast.error(errMsg(e))), [call]);
  useEffect(() => { load(); }, [load]);
  const remove = () => call("delete", "/admin/demo-data").then(() => { toast.success("Demo data removed"); load(); }).catch((e) => toast.error(errMsg(e)));
  const restore = () => call("post", "/admin/demo-data").then(() => { toast.success("Demo data restored"); load(); }).catch((e) => toast.error(errMsg(e)));
  if (!counts) return null;
  const any = counts.clinics + counts.doctors + counts.appointments > 0;
  return (
    <section className="space-y-4 rounded-3xl border-2 border-dashed border-cq-accent bg-white p-5" data-testid="demo-panel">
      <h3 className="text-lg font-bold">DEMO data</h3>
      <p className="text-sm text-cq-muted">Sample clinics and doctors are fictional, with placeholder addresses and 00000 phone numbers. Remove them before real patients use Sehat Sathi. Real clinics you add are never touched.</p>
      <p className="text-sm font-semibold" data-testid="demo-counts">{counts.clinics} clinics · {counts.doctors} doctors · {counts.appointments} appointments</p>
      <div className="flex flex-wrap gap-2">
        <AlertDialog>
          <AlertDialogTrigger asChild><ActBtn variant="danger" data-testid="demo-remove-button" disabled={!any}>Remove all demo data</ActBtn></AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remove all DEMO records?</AlertDialogTitle>
              <AlertDialogDescription>This deletes demo clinics, doctors, their appointments and history. Real records stay.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel data-testid="demo-remove-cancel">Cancel</AlertDialogCancel>
              <AlertDialogAction data-testid="demo-remove-confirm" onClick={remove}>Remove</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <ActBtn data-testid="demo-restore-button" disabled={counts.clinics > 0} onClick={restore}>Restore demo data</ActBtn>
      </div>
    </section>
  );
}

export function ActivityTab({ call }) {
  const [list] = useList(call, "/admin/audit");
  return (
    <ol className="space-y-2" data-testid="activity-list">
      {list.map((e) => (
        <li key={e.id} className="rounded-xl border border-cq-line bg-white px-4 py-2.5 text-sm">
          <span className="font-semibold">{e.action.replace(/_/g, " ")}</span>
          {e.token && <span className="ml-2 font-mono">{e.token}</span>}
          {e.ref_code && <span className="ml-2 text-cq-muted">{e.ref_code}</span>}
          {e.to_status && e.from_status !== e.to_status && <span className="ml-2 text-cq-muted">{e.from_status || "—"} → {e.to_status}</span>}
          <span className="block text-xs text-cq-muted">{fmtDateTime(e.at)} · by {e.actor_label || "—"}{e.note ? ` · ${e.note}` : ""}</span>
        </li>
      ))}
    </ol>
  );
}
