import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import type { AppProfile, AppRole } from "../lib/supabase";
import { supabase } from "../lib/supabase";
import { resolveProfile } from "../lib/roles";

interface AuthState {
  session: Session | null;
  user: User | null;
  profile: AppProfile | null;
  profileError: string | null;
  loading: boolean;
  role: AppRole | null;
  refreshProfile: (userId?: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<AppProfile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);
  const currentUserId = useRef<string | null>(null);
  const sessionRef = useRef<Session | null>(null);

  const loadProfile = useCallback(async (userId: string) => {
    const request = ++requestId.current;
    setProfileError(null);
    const [staffResult, customerResult] = await Promise.all([
      supabase.from("staff").select("id,full_name,role,is_active").eq("auth_user_id", userId).maybeSingle(),
      supabase.from("customers").select("id,first_name,last_name,phone,photo_path").eq("auth_user_id", userId).maybeSingle(),
    ]);
    if (request !== requestId.current) return;
    if (staffResult.error) throw new Error(`خطا در بررسی دسترسی کارکنان: ${staffResult.error.message}`);
    if (customerResult.error) throw new Error(`خطا در بررسی پروفایل مشتری: ${customerResult.error.message}`);

    const nextProfile = resolveProfile(staffResult.data, customerResult.data);
    if (request !== requestId.current) return;
    setProfile(nextProfile);
    if (!nextProfile) throw new Error("برای این حساب، پروفایل فعال کاربری پیدا نشد.");
  }, []);

  const refreshProfile = useCallback(async (userId?: string) => {
    const id = userId ?? sessionRef.current?.user.id;
    if (!id) {
      setProfile(null);
      setProfileError(null);
      return;
    }
    try {
      await loadProfile(id);
    } catch (error) {
      const message = error instanceof Error ? error.message : "خطای نامشخص هنگام بررسی نقش کاربر.";
      if (currentUserId.current === id) {
        setProfile(null);
        setProfileError(message);
      }
      throw error;
    }
  }, [loadProfile]);

  useEffect(() => {
    let alive = true;
    let authRefreshTimer: ReturnType<typeof setTimeout> | null = null;
    const applySession = (nextSession: Session | null) => {
      sessionRef.current = nextSession;
      setSession(nextSession);
    };

    const initialize = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!alive) return;
        applySession(data.session);
        currentUserId.current = data.session?.user.id ?? null;
        if (data.session?.user) {
          try {
            await refreshProfile(data.session.user.id);
          } catch {
            // The context stores the actionable error for protected routes.
          }
        } else {
          setProfile(null);
          setProfileError(null);
        }
      } catch (error) {
        if (alive) {
          setProfile(null);
          setProfileError(error instanceof Error ? error.message : "خطا در دریافت اطلاعات حساب.");
        }
      } finally {
        if (alive) setLoading(false);
      }
    };
    void initialize();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      const nextUserId = nextSession?.user.id ?? null;
      applySession(nextSession);
      if (!nextUserId) {
        currentUserId.current = null;
        requestId.current += 1;
        setProfile(null);
        setProfileError(null);
        setLoading(false);
        return;
      }
      if (event === "TOKEN_REFRESHED" && currentUserId.current === nextUserId) return;
      if (currentUserId.current === nextUserId && event !== "SIGNED_IN") return;

      currentUserId.current = nextUserId;
      setProfile(null);
      setProfileError(null);
      setLoading(true);
      // Defer Supabase queries until the auth callback has returned to avoid auth-lock deadlocks.
      authRefreshTimer = setTimeout(() => {
        void refreshProfile(nextUserId).catch(() => undefined).finally(() => {
          if (alive && currentUserId.current === nextUserId) setLoading(false);
        });
      }, 0);
    });

    return () => {
      alive = false;
      if (authRefreshTimer) clearTimeout(authRefreshTimer);
      requestId.current += 1;
      subscription.unsubscribe();
    };
  }, [refreshProfile]);

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) throw error;
    requestId.current += 1;
    currentUserId.current = null;
    sessionRef.current = null;
    setSession(null);
    setProfile(null);
    setProfileError(null);
    setLoading(false);
  }, []);

  const role: AppRole | null = profile?.kind === "customer" ? "customer" : profile?.kind === "staff" ? profile.role : null;
  const value = useMemo(() => ({
    session, user: session?.user ?? null, profile, profileError, loading, role, refreshProfile, signOut,
  }), [session, profile, profileError, loading, role, refreshProfile, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
