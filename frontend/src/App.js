import "@/App.css";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import { LangProvider } from "@/lib/i18n";
import PublicLayout from "@/components/cq/PublicLayout";
import StaffLayout, { AdminOnly } from "@/components/cq/StaffLayout";
import Home from "@/pages/Home";
import DoctorPage from "@/pages/DoctorPage";
import ClinicPage from "@/pages/ClinicPage";
import BookPage from "@/pages/BookPage";
import StatusPage from "@/pages/StatusPage";
import StatusLookup from "@/pages/StatusLookup";
import Privacy from "@/pages/Privacy";
import SignInPage, { SignUpPage } from "@/pages/SignInPage";
import MyAppointments from "@/pages/MyAppointments";
import StaffDashboard from "@/pages/staff/StaffDashboard";
import AdminPage from "@/pages/admin/AdminPage";

function App() {
  return (
    <LangProvider>
      <BrowserRouter>
        <ClerkAuthProvider>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/" element={<Home />} />
              <Route path="/doctor/:id" element={<DoctorPage />} />
              <Route path="/clinic/:id" element={<ClinicPage />} />
              <Route path="/book/:doctorId" element={<BookPage />} />
              <Route path="/s/:token" element={<StatusPage />} />
              <Route path="/status" element={<StatusLookup />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/my" element={<MyAppointments />} />
            </Route>
            <Route path="/sign-in/*" element={<SignInPage />} />
            <Route path="/sign-up/*" element={<SignUpPage />} />
            <Route element={<StaffLayout />}>
              <Route path="/staff" element={<StaffDashboard />} />
              <Route path="/admin" element={<AdminOnly><AdminPage /></AdminOnly>} />
            </Route>
          </Routes>
        </ClerkAuthProvider>
      </BrowserRouter>
      <Toaster position="top-center" richColors />
    </LangProvider>
  );
}

export default App;
