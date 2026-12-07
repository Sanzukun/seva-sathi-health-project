import { Link } from "react-router-dom";
import { useT } from "@/lib/i18n";

export default function Privacy() {
  const { t } = useT();
  return (
    <article className="mx-auto max-w-2xl space-y-5" data-testid="privacy-page">
      <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{t("pv_title")}</h1>
      <ul className="space-y-3">
        {["pv_1", "pv_2", "pv_3", "pv_4", "pv_5", "pv_6", "pv_7", "pv_8", "pv_9"].map((k) => (
          <li key={k} className="rounded-2xl border border-cq-line bg-white p-4 text-base leading-relaxed">{t(k)}</li>
        ))}
      </ul>
      <Link to="/" data-testid="privacy-back-home" className="inline-flex h-12 items-center rounded-xl bg-cq-ink px-5 font-semibold text-white hover:bg-cq-accent">{t("backHome")}</Link>
    </article>
  );
}
