import {useCallback,useState,type FormEvent} from "react";
import {Coffee,LogOut,Search,QrCode,CheckCircle2,History,RefreshCw} from "lucide-react";
import {useAuth} from "../context/AuthContext";
import {supabase,formatDate,errorMessage,normalizePhone} from "../lib/supabase";
type Coffee={id:string;name:string};
type Card={customer:{id:string;first_name:string;last_name:string;photo_path:string|null};plan:string;expires_at:string;already_redeemed_today:boolean;allowed_coffees:Coffee[]};
type HistoryRow={redemption_id:string;coffee_name:string;business_date:string;redeemed_at_tehran:string;operator_name:string};
export default function OperatorDashboard(){
 const {profile,signOut}=useAuth();
 const [token,setToken]=useState(""),[phone,setPhone]=useState(""),[card,setCard]=useState<Card|null>(null),[photoUrl,setPhotoUrl]=useState<string|null>(null),[history,setHistory]=useState<HistoryRow[]>([]),[coffeeId,setCoffeeId]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
 const loadHistory=useCallback(async(p:string)=>{if(!p){setHistory([]);return;}const {data,error}=await supabase.rpc("staff_customer_history",{p_phone:p,p_limit:20});if(error){setHistory([]);return;}setHistory((data??[]) as HistoryRow[]);},[]);
 async function showPhoto(path:string|null){setPhotoUrl(null);if(!path)return;const {data}=await supabase.storage.from("customer-photos").createSignedUrl(path,600);if(data?.signedUrl)setPhotoUrl(data.signedUrl);}
 async function afterLookup(data:Card,p:string){setCard(data);setCoffeeId(data.allowed_coffees?.[0]?.id??"");await showPhoto(data.customer.photo_path);await loadHistory(p);}
 
