import { createContext, useContext, useEffect, useState } from "react";
import { Navigate, NavLink, Outlet } from "react-router-dom";
import { Show, UserButton } from "@clerk/react";
import { Clock3 } from "lucide-react";
import { errMsg, useApi } from "@/lib/api";
import { BrandMark } from "@/components/cq/PublicLayout";

const MeCtx = createContext(null);
export const useMe = () => useContext(MeCtx);

const navCls = ({ isActive }) =>
  `rounded-full px-3 py-1.5 text-sm font-semibold transition-colors ${isActive ? "bg-cq-ink text-white" : "text-cq-ink hover:bg-cq-sand"}`;

function PendingAccess({ me }) {
  return (
    <div className="mx-auto max-w-md space-y-4 rounded-3xl border border-cq-line bg-white p-6 text-center" data-testid="pending-access">
      <Clock3 className="mx-auto h-10 w-10 text-cq-accent" />
      <h1 className="text-2xl font-extrabold">Waiting for clinic access</h1>
      <p className="text-sm text-cq-muted">
        You are signed in as <span className="font-semibold text-cq-ink">{me.email || "this account"}</span>, but no clinic is linked to it yet.
        Ask the Sehat Sathi admin to add this email under Admin → Staff access. Then refresh this page.
      </p>
    </div>
  );
}

function StaffShell({ me }) {
  return (
    <div className="min-h-screen bg-cq-cream text-cq-ink">
      <header className="sticky top-0 z-30 border-b border-cq-line bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <BrandMark />
            <span className="hidden rounded-full bg-cq-soft px-2.5 py-0.5 text-xs font-bold text-cq-deep sm:inline">Staff</span>
          </div>
          <nav className="flex items-center gap-1">
            {me.role !== "pending" && <NavLink to="/staff" end data-testid="nav-staff-queue" className={navCls}>Queue</NavLink>}
            {me.role === "admin" && <NavLink to="/admin" data-testid="nav-admin" className={navCls}>Admin</NavLink>}
            <span className="ml-2" data-testid="user-menu"><UserButton /></span>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-36 pt-5">
        {me.role === "pending" ? <PendingAccess me={me} /> : <Outlet />}
      </main>
    </div>
  );
}

function MeLoader() {
  const call = useApi();
  const [me, setMe] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    call("get", "/me").then(setMe).catch((e) => setErr(errMsg(e)));
  }, [call]);
  if (err) return <p className="p-6 text-red-800" data-testid="me-error">{err}</p>;
  if (!me) return <p className="p-6 text-cq-muted">Loading…</p>;
  return (
    <MeCtx.Provider value={{ me, call }}>
      <StaffShell me={me} />
    </MeCtx.Provider>
  );
}

export default function StaffLayout() {
  return (
    <>
      <Show when="signed-in"><MeLoader /></Show>
      <Show when="signed-out"><Navigate to="/sign-in?redirect_url=/staff" replace /></Show>
    </>
  );
}

export const AdminOnly = ({ children }) => (useMe().me.role === "admin" ? children : <Navigate to="/staff" replace />);
