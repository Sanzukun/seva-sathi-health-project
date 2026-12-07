import "@/App.css";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { SignUp } from "@clerk/react";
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
import SignInPage from "@/pages/SignInPage";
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
            </Route>
            <Route path="/sign-in/*" element={<SignInPage />} />
            <Route path="/sign-up/*" element={<div className="flex min-h-screen items-center justify-center bg-cq-cream p-4"><SignUp routing="path" path="/sign-up" signInUrl="/sign-in" /></div>} />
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
