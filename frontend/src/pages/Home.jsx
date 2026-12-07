import { useCallback, useEffect, useMemo, useState } from "react";
import { Baby, Bone, Ear, Eye, Flower2, HeartPulse, Search, Smile, Sparkles, Stethoscope, X } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { useT } from "@/lib/i18n";
import DoctorCard from "@/components/cq/DoctorCard";
import { EmergencyBanner } from "@/components/cq/PublicLayout";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const SPEC_ICON = {
  "General Physician": Stethoscope, Pediatrician: Baby, Orthopedic: Bone, ENT: Ear, Cardiologist: HeartPulse,
  Dentist: Smile, "Eye Specialist": Eye, Dermatologist: Sparkles, Gynecologist: Flower2,
};
const SHORTCUTS = ["General Physician", "Pediatrician", "Gynecologist", "Orthopedic", "ENT", "Dermatologist"];
const ALL = "__all";

const Chip = ({ active, onClick, children, testid }) => (
  <button
    data-testid={testid}
    onClick={onClick}
    className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${active ? "border-cq-ink bg-cq-ink text-white" : "border-cq-line bg-white text-cq-ink hover:border-cq-ink"}`}
  >
    {children}
  </button>
);

function useDoctors(filters) {
  const [state, setState] = useState({ loading: true, doctors: [], clinics: [], error: null });
  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v && v !== ALL));
      const { data } = await api.get("/public/doctors", { params });
      setState({ loading: false, doctors: data.doctors, clinics: data.clinics, error: null });
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: errMsg(e) }));
    }
  }, [filters]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

export default function Home() {
  const { t } = useT();
  const [meta, setMeta] = useState({ areas: [], specialties: [], today: "" });
  const [area, setArea] = useState(() => localStorage.getItem("cq_area") || ALL);
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [specialty, setSpecialty] = useState(ALL);
  const [clinicId, setClinicId] = useState(ALL);
  const [available, setAvailable] = useState(ALL);

  useEffect(() => { api.get("/public/meta").then((r) => setMeta(r.data)).catch(() => {}); }, []);
  useEffect(() => { const id = setTimeout(() => setQ(qInput), 350); return () => clearTimeout(id); }, [qInput]);
  useEffect(() => { localStorage.setItem("cq_area", area); setClinicId(ALL); }, [area]);

  const filters = useMemo(() => ({ area, q, specialty, clinic_id: clinicId, available }), [area, q, specialty, clinicId, available]);
  const { loading, doctors, clinics, error, reload } = useDoctors(filters);
  const hasFilters = q || specialty !== ALL || clinicId !== ALL || available !== ALL;
  const clear = () => { setQInput(""); setQ(""); setSpecialty(ALL); setClinicId(ALL); setAvailable(ALL); };

  return (
    <div className="space-y-7">
      <section className="cq-rise space-y-4 pt-2">
        <p className="text-sm font-medium text-cq-muted">{t("tagline")}</p>
        <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">{t("findDoctor")}</h1>
        <div>
          <p className="mb-2 text-sm font-semibold text-cq-muted">{t("chooseArea")}</p>
          <div className="cq-scroll flex gap-2 overflow-x-auto pb-1" data-testid="area-selector">
            <Chip testid="area-all" active={area === ALL} onClick={() => setArea(ALL)}>{t("allAreas")}</Chip>
            {meta.areas.map((a) => (
              <Chip key={a} testid={`area-${a.toLowerCase()}`} active={area === a} onClick={() => setArea(a)}>{a}</Chip>
            ))}
          </div>
        </div>
        <label className="flex h-14 items-center gap-3 rounded-2xl border-2 border-cq-line bg-white px-4 focus-within:border-cq-accent">
          <Search className="h-5 w-5 text-cq-muted" />
          <input
            data-testid="doctor-search-input"
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
            placeholder={t("searchPh")}
            className="h-full flex-1 bg-transparent text-base outline-none placeholder:text-cq-muted"
          />
          {qInput && (
            <button data-testid="search-clear" onClick={() => setQInput("")} aria-label="Clear search"><X className="h-4 w-4" /></button>
          )}
        </label>
      </section>

      <section>
        <h2 className="mb-3 text-base font-bold md:text-lg">{t("specialties")}</h2>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {SHORTCUTS.map((s) => {
            const Icon = SPEC_ICON[s] || Stethoscope;
            const on = specialty === s;
            return (
              <button
                key={s}
                data-testid={`specialty-shortcut-${s.toLowerCase().replace(/\s+/g, "-")}`}
                onClick={() => setSpecialty(on ? ALL : s)}
                className={`flex flex-col items-center gap-2 rounded-2xl border p-3 text-center text-xs font-semibold transition-colors ${on ? "border-cq-accent bg-cq-soft text-cq-deep" : "border-cq-line bg-white hover:border-cq-accent"}`}
              >
                <Icon className="h-6 w-6" strokeWidth={1.75} />
                <span className="leading-tight">{s}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3" data-testid="filters">
        <Select value={specialty} onValueChange={setSpecialty}>
          <SelectTrigger data-testid="filter-specialty" className="h-12 rounded-xl bg-white"><SelectValue placeholder={t("specialty")} /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("anySpecialty")}</SelectItem>
            {meta.specialties.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={clinicId} onValueChange={setClinicId}>
          <SelectTrigger data-testid="filter-clinic" className="h-12 rounded-xl bg-white"><SelectValue placeholder={t("clinic")} /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("anyClinic")}</SelectItem>
            {clinics.map((c) => <SelectItem key={c.id} value={c.id}>{c.name} · {c.area}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={available} onValueChange={setAvailable}>
          <SelectTrigger data-testid="filter-availability" className="h-12 rounded-xl bg-white"><SelectValue placeholder={t("availability")} /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("anyTime")}</SelectItem>
            <SelectItem value="today">{t("today")}</SelectItem>
            <SelectItem value="week">{t("next7")}</SelectItem>
          </SelectContent>
        </Select>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <p data-testid="doctor-count" className="text-sm font-semibold text-cq-muted">{loading ? t("loading") : t("doctorsFound", { n: doctors.length })}</p>
          {hasFilters && <button data-testid="clear-filters" onClick={clear} className="text-sm font-semibold text-cq-accent">{t("clear")}</button>}
        </div>
        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" data-testid="doctors-error">
            {error} <button onClick={reload} className="ml-2 font-semibold underline">{t("tryAgain")}</button>
          </div>
        )}
        {!loading && !error && doctors.length === 0 && (
          <p data-testid="no-results" className="rounded-2xl border border-dashed border-cq-line bg-white p-6 text-center text-cq-muted">{t("noResults")}</p>
        )}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {doctors.map((d, i) => <DoctorCard key={d.id} d={d} today={meta.today} index={i} />)}
        </div>
      </section>

      <EmergencyBanner />
    </div>
  );
}
