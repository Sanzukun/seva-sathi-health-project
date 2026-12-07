const TZ = "Asia/Kolkata";
const LOC = { en: "en-IN", bn: "bn-IN", hi: "hi-IN" };

export const fmtTime = (t) => {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};

export const fmtDate = (d, lang = "en", opts = { weekday: "short", day: "numeric", month: "short" }) =>
  d ? new Date(`${d}T12:00:00+05:30`).toLocaleDateString(LOC[lang] || "en-IN", { ...opts, timeZone: TZ }) : "";

export const fmtClock = (iso) =>
  iso
    ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true, timeZone: TZ })
    : "";

export const fmtDateTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: TZ })
    : "";

export const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const fmtDays = (days = []) => {
  const s = [...days].sort();
  if (s.length === 7) return "Every day";
  const contiguous = s.length > 2 && s.every((d, i) => i === 0 || d === s[i - 1] + 1);
  if (contiguous) return `${DAY_NAMES[s[0]]}–${DAY_NAMES[s[s.length - 1]]}`;
  return s.map((d) => DAY_NAMES[d]).join(", ");
};

export const telHref = (phone) => {
  const digits = (phone || "").replace(/[^\d+]/g, "");
  return digits ? `tel:${digits}` : null;
};

export const isDemoPhone = (phone) => /^\+?91?\s*0{5}/.test(phone || "");

export const relDay = (d, today, t, lang) => {
  if (d === today) return t("today");
  if (!today) return fmtDate(d, lang);
  const tm = new Date(`${today}T12:00:00+05:30`);
  tm.setDate(tm.getDate() + 1);
  if (d === tm.toISOString().slice(0, 10)) return t("tomorrow");
  return fmtDate(d, lang);
};

export const STATUS_STYLE = {
  awaiting: "bg-amber-50 text-amber-800 border-amber-200",
  confirmed: "bg-blue-50 text-blue-800 border-blue-200",
  checked_in: "bg-orange-50 text-orange-800 border-orange-200",
  in_consultation: "bg-emerald-50 text-emerald-800 border-emerald-200",
  completed: "bg-stone-100 text-stone-600 border-stone-200",
  declined: "bg-red-50 text-red-800 border-red-200",
  no_show: "bg-red-50 text-red-800 border-red-200",
};
