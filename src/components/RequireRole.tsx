import { type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import type { AppRole } from "../lib/supabase";

interface RequireRoleProps {
  role: AppRole;
  children: ReactNode;
}

/**
 * Server-backed route guard. Access is decided by the `role` stored on the
 * profiles table (server-side source of truth), not by what the UI shows.
 */
export function RequireRole({ role, children }: RequireRoleProps) {
  const { session, profile, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream-50">
        <div className="w-10 h-10 border-4 border-brown-200 border-t-brown-600 rounded-full animate-spin" />
      </div>
    );
  }

  if (!session || !profile) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (profile.role !== role) {
    // Signed in but wrong role: send them to their own dashboard.
    return <Navigate to={`/${profile.role}`} replace />;
  }

  return <>{children}</>;
}
