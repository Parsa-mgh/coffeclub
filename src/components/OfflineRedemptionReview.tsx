import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, RefreshCw, XCircle } from "lucide-react";
import { supabase, errorMessage, formatDate } from "../lib/supabase";

type ReviewItem = {
  id: string; phone: string; customer_name: string | null; coffee_name: string | null;
  operator_name: string | null; recorded_at: string; synced_at: string; reason: string | null;
};
export default function OfflineRedemptionReview() {
  const [items,setItems]=useState<ReviewItem[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const load=useCallback(async()=>{
    setError("");
    const {data,error}=await supabase.rpc("manager_offline_redemptions");
    if(error){setError(errorMessage(error,"دریافت موارد نیازمند بررسی انجام نشد."));return;}
    setItems((data??[]) as ReviewItem[]);
  },[]);
  useEffect(()=>{void load();},[load]);
  async function review(id:string,decision:"approve"|"reject"){
    setBusy(true);setError("");setMessage("");
    const {data,error}=await supabase.rpc("review_offline_redemption",{p_event_id:id,p_decision:decision});
    if(error)setError(errorMessage(error,"ثبت تصمیم مدیر انجام نشد."));
    else {setMessage(decision==="approve"?"مصرف پس از بررسی مدیر ثبت نهایی شد.":"درخواست مصرف رد شد.");await load();}
    setBusy(false);
  }
  return <section className="rounded-3xl border border-amber-200 bg-white p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="flex items-center gap-2 text-lg font-black"><AlertTriangle size={19}/> بررسی ثبت‌های آفلاین</h2><p className="mt-1 text-xs text-brown-500">مواردی که با اطلاعات اشتراک یا سهمیه تطبیق خودکار نداشته‌اند.</p></div>
      <button type="button" onClick={()=>void load()} className="flex items-center gap-2 rounded-xl border border-brown-200 px-3 py-2 text-sm"><RefreshCw size={15}/> بروزرسانی</button>
    </div>
    {error&&<p role="alert" className="mt-3 rounded-xl bg-error-500/10 p-3 text-sm text-error-600">{error}</p>}
    {message&&<p role="status" className="mt-3 rounded-xl bg-success-500/10 p-3 text-sm text-success-600">{message}</p>}
    <div className="mt-4 space-y-3">
      {items.map(item=><article key={item.id} className="rounded-2xl border border-amber-100 bg-amber-50/50 p-4">
        <div className="flex flex-wrap justify-between gap-2"><b>{item.customer_name||"مشتری شناسایی‌نشده"}</b><span dir="ltr" className="text-sm text-brown-500">{item.phone}</span></div>
        <p className="mt-2 text-sm">نوشیدنی: <b>{item.coffee_name||"نامشخص"}</b></p>
        <p className="mt-1 text-xs text-brown-500">اپراتور: {item.operator_name||"نامشخص"} · زمان ثبت: {formatDate(item.recorded_at)}</p>
        <p className="mt-2 rounded-lg bg-white p-2 text-sm text-amber-800">علت بررسی: {item.reason||"نیازمند بررسی مدیر"}</p>
        <div className="mt-3 flex gap-2">
          <button type="button" disabled={busy} onClick={()=>void review(item.id,"approve")} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-success-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-50"><CheckCircle2 size={16}/> تأیید و ثبت مصرف</button>
          <button type="button" disabled={busy} onClick={()=>void review(item.id,"reject")} className="flex items-center justify-center gap-2 rounded-xl border border-error-200 px-3 py-2 text-sm font-bold text-error-600 disabled:opacity-50"><XCircle size={16}/> رد</button>
        </div>
      </article>)}
      {items.length===0&&<p className="rounded-xl bg-cream-50 p-5 text-center text-sm text-brown-400">موردی برای بررسی وجود ندارد.</p>}
    </div>
  </section>;
}
