import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Coffee, Loader2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import type { AppRole } from "../lib/supabase";

/**
 * After login, send each user to the dashboard that matches their
 * server-verified role.
 */
export default function RoleRedirect() {
  const { profile, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && profile) {
      navigate(`/${profile.role}`, { replace: true });
    } else if (!loading && !profile) {
      navigate("/login", { replace: true });
    }
  }, [loading, profile, navigate]);

  return (
    <div className="min-h-screen bg-cream-50 flex flex-col items-center justify-center gap-4">
      <Coffee className="w-10 h-10 text-brown-400" />
      <Loader2 className="w-6 h-6 animate-spin text-brown-300" />
    </div>
  );
}

export function roleHomePath(role: AppRole): string {
  return `/${role}`;
}
