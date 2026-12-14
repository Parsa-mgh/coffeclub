import { type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import type { AppRole } from "../lib/supabase";

export function RequireRole({ role, children }: { role: AppRole; children: ReactNode }) {
  const { session, profile, loading, role: currentRole } = useAuth();
  const location = useLocation();
  if (loading) return <div className="min-h-screen grid place-items-center bg-cream-50"><div className="h-10 w-10 animate-spin rounded-full border-4 border-brown-200 border-t-brown-600" /></div>;
  if (!session) return <Navigate to="/login" state={{ from: location }} replace />;
  if (!profile || !currentRole) return <Navigate to="/login" replace />;
  if (currentRole !== role) return <Navigate to={currentRole === "customer" ? "/customer" : currentRole === "admin" ? "/admin" : "/operator"} replace />;
  return <>{children}</>;
}
