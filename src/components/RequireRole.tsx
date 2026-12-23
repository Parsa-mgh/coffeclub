import { type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import type { AppRole } from "../lib/supabase";
import { dashboardPath } from "../lib/roles";
import { RoleLookupFailed } from "./RoleLookupFailed";

export function RequireRole({ role, children }: { role: AppRole; children: ReactNode }) {
  const { session, profile, profileError, loading, role: currentRole } = useAuth();
  const location = useLocation();
  if (loading) return <div className="min-h-screen grid place-items-center bg-cream-50"><div className="h-10 w-10 animate-spin rounded-full border-4 border-brown-200 border-t-brown-600" /></div>;
  if (!session) return <Navigate to="/login" state={{ from: location }} replace />;
  if (profileError) return <RoleLookupFailed />;
  if (!profile || !currentRole) return <Navigate to="/login" replace />;
  if (currentRole !== role && !(role === "admin" && currentRole === "manager")) return <Navigate to={dashboardPath(currentRole)} replace />;
  return <>{children}</>;
}
