import {useState,type FormEvent} from "react";
import {Coffee,LogOut,QrCode,CheckCircle2,UserPlus} from "lucide-react";
import {useAuth} from "../context/AuthContext";
import {supabase,formatDate,errorMessage,normalizePhone,toEnglishDigits} from "../lib/supabase";
type MenuCoffee={id:string;name:string;image_path?:string|null};
type Card={customer:{id:string;first_name:string;last_name:string;photo_path:string|null};plan:string;expires_at:string;already_redeemed_today:boolean;allowed_coffees:MenuCoffee[]};
export default function OperatorDashboard(){
 const {profile,signOut}=useAuth();
 const [token,setToken]=useState(""),[card,setCard]=useState<Card|null>(null),[photoUrl,setPhotoUrl]=useState<string|null>(null),[coffeeId,setCoffeeId]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
 const [showAdd,setShowAdd]=useState(false),[newCustomer,setNewCustomer]=useState({phone:"",first:"",last:"",password:""}),[newPhoto,setNewPhoto]=useState<File|null>(null),[addBusy,setAddBusy]=useState(false);
  async function showPhoto(path:string|null){setPhotoUrl(null);if(!path)return;const {data}=await supabase.storage.from("customer-photos").createSignedUrl(path,600);if(data?.signedUrl)setPhotoUrl(data.signedUrl);}
 async function afterLookup(data:Card){
  const ids=data.allowed_coffees?.map(x=>x.id)??[];
  const {data:menu}=ids.length?await supabase.from("coffee_menu").select("id,name,image_path").in("id",ids):{data:[]};
  const enriched={...data,allowed_coffees:(data.allowed_coffees??[]).map(x=>({...x,...(menu??[]).find(m=>m.id===x.id)}))};
  setCard(enriched);setCoffeeId(enriched.allowed_coffees?.[0]?.id??"");
  await showPhoto(data.customer.photo_path);
}
 async function findByToken(e:FormEvent){e.preventDefault();const t=toEnglishDigits(token.trim());if(!/^[0-9]{4}$/.test(t)){setError("کد باید دقیقاً چهار رقم باشد.");return;}setBusy(true);setError("");setMessage("");setCard(null);const {data,error}=await supabase.rpc("lookup_qr",{p_token:t});if(error){setError(errorMessage(error,"کد نامعتبر یا منقضی شده است."));setBusy(false);return;}setToken(t);await afterLookup(data as Card);setBusy(false);}
  async function redeem(){if(!card||!coffeeId||!token.trim())return;setBusy(true);setError("");setMessage("");const {data,error}=await supabase.rpc("redeem_coffee",{p_token:toEnglishDigits(token.trim()),p_coffee_id:coffeeId});if(error){setError(errorMessage(error,"ثبت مصرف انجام نشد."));setBusy(false);return;}setMessage(`قهوه «${(data as {coffee?:string})?.coffee??""}» برای ${card.customer.first_name} ${card.customer.last_name} ثبت شد.`);setCard({...card,already_redeemed_today:true});setToken("");setBusy(false);}
 async function addCustomer(e:FormEvent){e.preventDefault();setAddBusy(true);setError("");setMessage("");try{
 const p=normalizePhone(newCustomer.phone);
 if(!/^09[0-9]{9}$/.test(p))throw new Error("شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد.");
 if(!newCustomer.first.trim()||!newCustomer.last.trim())throw new Error("نام و نام خانوادگی را کامل وارد کن.");
 if(newCustomer.password.length<6)throw new Error("رمز عبور باید حداقل ۶ کاراکتر باشد.");
 let photoPath:string|null=null;
 if(newPhoto){if(newPhoto.size>1024*1024)throw new Error("حجم عکس باید کمتر از یک مگابایت باشد.");if(!["image/jpeg","image/png","image/webp"].includes(newPhoto.type))throw new Error("فرمت عکس باید JPG، PNG یا WebP باشد.");photoPath=`${p}/${crypto.randomUUID()}.${newPhoto.type==="image/png"?"png":newPhoto.type==="image/webp"?"webp":"jpg"}`;const {error:upErr}=await supabase.storage.from("customer-photos").upload(photoPath,newPhoto,{contentType:newPhoto.type,upsert:false});if(upErr)throw upErr;}
 const {error}=await supabase.rpc("create_customer",{p_phone:p,p_first_name:newCustomer.first.trim(),p_last_name:newCustomer.last.trim(),p_password:newCustomer.password,p_photo_path:photoPath});
 if(error){if(photoPath)await supabase.storage.from("customer-photos").remove([photoPath]);throw error;}
 setMessage("مشتری با موفقیت ثبت شد. پس از فعال‌شدن اشتراک، می‌تواند کد دریافت قهوه بسازد.");
 setNewCustomer({phone:"",first:"",last:"",password:""});setNewPhoto(null);setShowAdd(false);setToken("");
 }catch(caught){setError(errorMessage(caught,"ثبت مشتری انجام نشد."));}finally{setAddBusy(false);}}
 const name=profile?.kind==="staff"?profile.full_name:"اپراتور";
 return <main dir="rtl" className="min-h-screen bg-cream-50 text-brown-900">
  <header className="sticky top-0 z-10 border-b border-brown-100 bg-brown-800 text-white"><div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4"><div className="flex items-center gap-2 font-black"><Coffee/> پنل اپراتور</div><div className="flex items-center gap-3"><span className="hidden text-sm text-cream-200 sm:block">{name}</span><button onClick={()=>void signOut()} className="flex items-center gap-2 rounded-full border border-white/30 px-3 py-2 text-sm"><LogOut size={16}/> خروج</button></div></div></header>
  <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
   <section className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm text-brown-500">ثبت دریافت قهوه</p><h1 className="mt-1 text-3xl font-black">تأیید کد دریافت قهوه</h1></div><button onClick={()=>{setShowAdd(v=>!v);setError("");setMessage("");}} className="flex items-center gap-2 rounded-xl bg-brown-700 px-4 py-3 text-sm font-bold text-white"><UserPlus size={17}/> افزودن مشتری</button></section>
   {error&&<p role="alert" className="rounded-xl bg-error-500/10 p-3 text-sm text-error-500">{error}</p>}
   {message&&<p role="status" className="rounded-xl bg-success-500/10 p-3 text-sm text-success-500">{message}</p>}
   {showAdd&&<section className="rounded-3xl border border-brown-100 bg-white p-5"><h2 className="mb-1 flex items-center gap-2 text-lg font-black"><UserPlus size={19}/> مشتری جدید</h2><p className="mb-4 text-xs text-brown-400">بعد از ثبت، اشتراک را مدیر فعال می‌کند.</p>
    <form onSubmit={addCustomer} className="grid gap-3 sm:grid-cols-2">
     <label className="block text-sm font-bold">نام<input required value={newCustomer.first} onChange={e=>setNewCustomer({...newCustomer,first:e.target.value})} className="mt-2 w-full rounded-xl border border-brown-200 bg-cream-50 p-3"/></label>
     <label className="block text-sm font-bold">نام خانوادگی<input required value={newCustomer.last} onChange={e=>setNewCustomer({...newCustomer,last:e.target.value})} className="mt-2 w-full rounded-xl border border-brown-200 bg-cream-50 p-3"/></label>
     <label className="block text-sm font-bold">شماره موبایل<input required value={newCustomer.phone} onChange={e=>setNewCustomer({...newCustomer,phone:e.target.value})} dir="ltr" inputMode="tel" placeholder="09xxxxxxxxx" className="mt-2 w-full rounded-xl border border-brown-200 bg-cream-50 p-3"/></label>
     <label className="block text-sm font-bold">رمز عبور (حداقل ۶ کاراکتر)<input required value={newCustomer.password} onChange={e=>setNewCustomer({...newCustomer,password:e.target.value})} dir="ltr" className="mt-2 w-full rounded-xl border border-brown-200 bg-cream-50 p-3"/></label>
     <label className="block text-sm font-bold sm:col-span-2">عکس مشتری (اختیاری، JPG/PNG/WebP، حداکثر ۱ مگابایت)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setNewPhoto(e.target.files?.[0]??null)} className="mt-2 block w-full text-sm"/></label>
     <div className="flex gap-2 sm:col-span-2"><button disabled={addBusy} className="flex-1 rounded-xl bg-brown-700 p-3 font-bold text-white disabled:opacity-50">{addBusy?"در حال ثبت…":"ثبت مشتری"}</button><button type="button" onClick={()=>{setShowAdd(false);setNewPhoto(null);}} className="rounded-xl border border-brown-200 px-4">انصراف</button></div>
    </form></section>}
   <section className="rounded-3xl border border-brown-100 bg-white p-5"><form onSubmit={findByToken}><h2 className="mb-3 flex items-center gap-2 font-black"><QrCode size={18}/> کد چهاررقمی مشتری</h2><p className="mb-3 text-xs text-brown-400">کدی را که مشتری ساخته وارد کن. کد فقط دو دقیقه اعتبار دارد.</p><input value={token} onChange={e=>{setToken(toEnglishDigits(e.target.value).replace(/[^0-9]/g,"").slice(0,4));setCard(null);setPhotoUrl(null);}} dir="ltr" inputMode="numeric" maxLength={4} autoComplete="one-time-code" placeholder="مثلاً ۴۸۲۱" className="w-full rounded-xl border border-brown-200 bg-cream-50 p-3 text-center font-mono text-2xl tracking-[0.5em]"/><button disabled={busy||token.length!==4} className="mt-3 w-full rounded-xl bg-brown-700 p-3 font-bold text-white disabled:opacity-50">بررسی و نمایش مشتری</button></form></section>
   {card&&<section className="rounded-3xl border border-brown-100 bg-white p-6">
    <div className="flex flex-wrap items-center gap-4">
     {photoUrl&&<img src={photoUrl} alt="" className="h-16 w-16 rounded-full object-cover"/>}
     <div className="flex-1"><p className="text-xl font-black">{card.customer.first_name} {card.customer.last_name}</p><p className="mt-1 text-sm text-brown-500">{card.plan} · اعتبار تا {formatDate(card.expires_at)}</p></div>
     {card.already_redeemed_today?<span className="rounded-full bg-error-500/10 px-3 py-1 text-xs font-bold text-error-500">امروز مصرف کرده</span>:<span className="rounded-full bg-success-500/10 px-3 py-1 text-xs font-bold text-success-500">سهمیه امروز آزاد</span>}
    </div>
    <div className="mt-5"><p className="mb-2 text-sm font-bold">منوی مجاز این اشتراک</p><div className="grid gap-2 sm:grid-cols-2">{card.allowed_coffees.map(c=><button type="button" key={c.id} onClick={()=>setCoffeeId(c.id)} disabled={card.already_redeemed_today} className={`flex items-center gap-3 rounded-xl border p-2 text-right ${coffeeId===c.id?"border-brown-600 bg-brown-50":"border-brown-100 bg-white"} disabled:opacity-50`}>{c.image_path?<img src={supabase.storage.from("coffee-menu").getPublicUrl(c.image_path).data.publicUrl} alt={c.name} className="h-16 w-16 rounded-lg object-cover"/>:<span className="grid h-16 w-16 place-items-center rounded-lg bg-cream-100"><Coffee/></span>}<span className="font-bold">{c.name}</span></button>)}</div></div>
    <button onClick={()=>void redeem()} disabled={busy||card.already_redeemed_today||!coffeeId} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brown-700 p-3 font-bold text-white disabled:opacity-50">{busy?"در حال ثبت…":<><CheckCircle2 size={18}/> ثبت دریافت قهوه</>}</button>
   </section>}
  </div>
 </main>;
  }
