import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { dashboardPath } from "../lib/roles";
import { RoleLookupFailed } from "../components/RoleLookupFailed";

export default function RoleRedirect() {
  const { loading, role, session, profileError } = useAuth();
  if (loading) return <div className="min-h-screen grid place-items-center bg-cream-50"><div className="h-10 w-10 animate-spin rounded-full border-4 border-brown-200 border-t-brown-600" /></div>;
  if (!session) return <Navigate to="/login" replace />;
  if (profileError) return <RoleLookupFailed />;
  if (role) return <Navigate to={dashboardPath(role)} replace />;
  return <Navigate to="/login" replace />;
}
