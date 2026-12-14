import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase, type AppProfile, type AppRole } from "../lib/supabase";
interface AuthState { session:Session|null; user:User|null; profile:AppProfile|null; loading:boolean; role:AppRole|null; refreshProfile:(userId?:string)=>Promise<void>; signOut:()=>Promise<void>; }
const AuthContext=createContext<AuthState|undefined>(undefined);
export function AuthProvider({children}:{children:ReactNode}) {
 const [session,setSession]=useState<Session|null>(null),[profile,setProfile]=useState<AppProfile|null>(null),[loading,setLoading]=useState(true);
 const loadProfile=useCallback(async(userId:string)=>{
  const [s,c]=await Promise.all([
   supabase.from("staff").select("id,full_name,role,is_active").eq("auth_user_id",userId).maybeSingle(),
   supabase.from("customers").select("id,first_name,last_name,phone,photo_path").eq("auth_user_id",userId).maybeSingle()
  ]);
  if(s.error) throw s.error; if(c.error) throw c.error;
  if(s.data?.is_active) setProfile({...s.data,kind:"staff"} as AppProfile);
  else if(c.data) setProfile({...c.data,kind:"customer"} as AppProfile);
  else setProfile(null);
 },[]);
 const refreshProfile=useCallback(async(userId?:string)=>{const id=userId??session?.user.id;if(!id){setProfile(null);return;} await loadProfile(id);},[session,loadProfile]);
 useEffect(()=>{
  let alive=true;
  const init=async()=>{try{const {data}=await supabase.auth.getSession();if(!alive)return;setSession(data.session);if(data.session?.user)await loadProfile(data.session.user.id);}catch{if(alive)setProfile(null);}finally{if(alive)setLoading(false);}};
  void init();
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,next)=>{
   setSession(next);setProfile(null);
   if(!next?.user){setLoading(false);return;}
   setLoading(true);Promise.resolve().then(()=>loadProfile(next.user.id)).catch(()=>setProfile(null)).finally(()=>setLoading(false));
  });
  return()=>{alive=false;subscription.unsubscribe();};
 },[loadProfile]);
 const signOut=useCallback(async()=>{const {error}=await supabase.auth.signOut();if(error)throw error;setProfile(null);},[]);
 const role:AppRole|null=profile?.kind==="customer"?"customer":profile?.kind==="staff"?profile.role:null;
 const value=useMemo(()=>({session,user:session?.user??null,profile,loading,role,refreshProfile,signOut}),[session,profile,loading,role,refreshProfile,signOut]);
 return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth(){const c=useContext(AuthContext);if(!c)throw new Error("useAuth must be used within AuthProvider");return c;}
