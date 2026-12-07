import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api, errMsg } from "@/lib/api";
import { useT } from "@/lib/i18n";
import DoctorCard from "@/components/cq/DoctorCard";
import { EmergencyBanner } from "@/components/cq/PublicLayout";
import { BackLink, ClinicInfo } from "@/pages/DoctorPage";

export default function ClinicPage() {
  const { id } = useParams();
  const { t } = useT();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [today, setToday] = useState("");

  useEffect(() => {
    api.get(`/public/clinics/${id}`).then((r) => setData(r.data)).catch((e) => setError(errMsg(e)));
    api.get("/public/meta").then((r) => setToday(r.data.today)).catch(() => {});
  }, [id]);

  if (error) return <div className="space-y-4"><BackLink to="/" /><p data-testid="clinic-error" className="rounded-2xl bg-red-50 p-4 text-red-800">{error}</p></div>;
  if (!data) return <p className="text-cq-muted">{t("loading")}</p>;

  return (
    <div className="space-y-5">
      <BackLink />
      <ClinicInfo clinic={data.clinic} showLink={false} />
      <h2 className="text-base font-bold md:text-lg">{t("doctorsHere")}</h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {data.doctors.map((d, i) => (
          <DoctorCard key={d.id} d={{ ...d, clinic: data.clinic }} today={today} index={i} />
        ))}
      </div>
      <EmergencyBanner />
    </div>
  );
}
