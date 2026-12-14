import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
export default function RoleRedirect() {
  const { loading, role } = useAuth();
  if (loading) return <div className="min-h-screen grid place-items-center bg-cream-50"><div className="h-10 w-10 animate-spin rounded-full border-4 border-brown-200 border-t-brown-600" /></div>;
  if (role === "customer") return <Navigate to="/customer" replace />;
  if (role === "admin") return <Navigate to="/admin" replace />;
  if (role === "operator") return <Navigate to="/operator" replace />;
  return <Navigate to="/login" replace />;
}
