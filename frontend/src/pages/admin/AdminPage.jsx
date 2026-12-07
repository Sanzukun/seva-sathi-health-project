import { useMe } from "@/components/cq/StaffLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ClinicsTab, DoctorsTab } from "@/pages/admin/ClinicDoctorTabs";
import { ActivityTab, DemoTab, SpecialtiesTab, StaffTab } from "@/pages/admin/AdminTabs";

const TABS = [
  ["clinics", "Clinics", ClinicsTab],
  ["doctors", "Doctors & hours", DoctorsTab],
  ["staff", "Staff access", StaffTab],
  ["specialties", "Specialties", SpecialtiesTab],
  ["demo", "Demo data", DemoTab],
  ["activity", "Activity log", ActivityTab],
];

export default function AdminPage() {
  const { call } = useMe();
  return (
    <div className="space-y-5" data-testid="admin-page">
      <h1 className="text-3xl font-extrabold tracking-tight">Admin</h1>
      <Tabs defaultValue="clinics">
        <TabsList className="cq-scroll h-auto w-full justify-start gap-1 overflow-x-auto rounded-2xl bg-white p-1">
          {TABS.map(([k, l]) => (
            <TabsTrigger key={k} value={k} data-testid={`admin-tab-${k}`} className="rounded-xl px-4 py-2 data-[state=active]:bg-cq-ink data-[state=active]:text-white">{l}</TabsTrigger>
          ))}
        </TabsList>
        {TABS.map(([k, , C]) => (
          <TabsContent key={k} value={k} className="pt-3"><C call={call} /></TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
