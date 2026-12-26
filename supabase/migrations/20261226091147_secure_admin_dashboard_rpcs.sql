alter function public.admin_business_overview() security definer;
alter function public.admin_cafe_summary(uuid) security definer;
alter function public.admin_cafe_customers(uuid,text) security definer;
alter function public.admin_cafe_analytics(uuid,date,date) security definer;