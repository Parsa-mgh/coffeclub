import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const respond = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const toEnglishDigits = (value: string) => value
  .replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
  .replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return respond({ error: "METHOD_NOT_ALLOWED" }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = request.headers.get("Authorization");
  if (!url || !anonKey || !serviceKey || !authorization) return respond({ error: "AUTH_CONFIGURATION_ERROR" }, 500);

  const callerClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const adminClient = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    const { data: callerData, error: callerError } = await callerClient.auth.getUser();
    if (callerError || !callerData.user) return respond({ error: "UNAUTHENTICATED" }, 401);
    const { data: staff, error: staffError } = await adminClient
      .from("staff").select("id,role,is_active").eq("auth_user_id", callerData.user.id).maybeSingle();
    if (staffError) return respond({ error: "ROLE_LOOKUP_FAILED" }, 500);
    if (!staff || !staff.is_active || (staff.role !== "admin" && staff.role !== "manager")) return respond({ error: "FORBIDDEN" }, 403);

    const body = await request.json();
    const action = String(body?.action ?? "");

    if (action === "create_customer") {
      const phone = toEnglishDigits(String(body.phone ?? "")).replace(/[\s-]/g, "");
      const firstName = String(body.first_name ?? "").trim();
      const lastName = String(body.last_name ?? "").trim();
      const password = String(body.password ?? "");
      const photoPath = String(body.photo_path ?? "").trim();
      if (!/^09[0-9]{9}$/.test(phone)) return respond({ error: "INVALID_PHONE" }, 400);
      if (password.length < 8) return respond({ error: "WEAK_PASSWORD" }, 400);
      if (!firstName || !lastName) return respond({ error: "NAME_REQUIRED" }, 400);
      if (!photoPath || !photoPath.startsWith(phone + "/")) return respond({ error: "PHOTO_REQUIRED" }, 400);

      const { data: created, error: createError } = await adminClient.auth.admin.createUser({
        email: phone + "@customers.coffeeclub.app", password, email_confirm: true,
        user_metadata: { account_type: "customer" },
      });
      if (createError || !created.user) {
        const duplicate = createError?.message.toLowerCase().includes("already") ?? false;
        return respond({ error: duplicate ? "PHONE_EXISTS" : "CUSTOMER_AUTH_CREATE_FAILED" }, duplicate ? 409 : 400);
      }

      const { data: customer, error: insertError } = await adminClient.from("customers").insert({
        auth_user_id: created.user.id, phone, first_name: firstName, last_name: lastName, photo_path: photoPath,
      }).select("id").single();
      if (insertError || !customer) {
        await adminClient.auth.admin.deleteUser(created.user.id);
        return respond({ error: insertError?.code === "23505" ? "PHONE_EXISTS" : "CUSTOMER_PROFILE_CREATE_FAILED" }, 400);
      }

      const { error: auditError } = await adminClient.from("audit_logs").insert({
        actor_auth_user_id: callerData.user.id, action: "customer_created", entity_type: "customer",
        entity_id: customer.id, details: { phone },
      });
      if (auditError) {
        await adminClient.from("customers").delete().eq("id", customer.id);
        await adminClient.auth.admin.deleteUser(created.user.id);
        return respond({ error: "AUDIT_LOG_FAILED" }, 500);
      }
      return respond({ success: true, customer_id: customer.id });
    }

    if (action === "create_staff") {\n      if (staff.role !== "admin") return respond({ error: "FORBIDDEN" }, 403);
      const email = String(body.email ?? "").trim().toLowerCase();
      const fullName = String(body.full_name ?? "").trim();
      const password = String(body.password ?? "");
      const role = String(body.role ?? "operator");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return respond({ error: "INVALID_EMAIL" }, 400);
      if (password.length < 8) return respond({ error: "WEAK_PASSWORD" }, 400);
      if (!fullName) return respond({ error: "NAME_REQUIRED" }, 400);
      if (role !== "admin" && role !== "manager" && role !== "operator") return respond({ error: "INVALID_ROLE" }, 400);

      const { data: created, error: createError } = await adminClient.auth.admin.createUser({
        email, password, email_confirm: true, user_metadata: { account_type: "staff", role },
      });
      if (createError || !created.user) {
        const duplicate = createError?.message.toLowerCase().includes("already") ?? false;
        return respond({ error: duplicate ? "EMAIL_EXISTS" : "STAFF_AUTH_CREATE_FAILED" }, duplicate ? 409 : 400);
      }

      const { data: newStaff, error: insertError } = await adminClient.from("staff").insert({
        auth_user_id: created.user.id, full_name: fullName, role, is_active: true,
      }).select("id").single();
      if (insertError || !newStaff) {
        await adminClient.auth.admin.deleteUser(created.user.id);
        return respond({ error: "STAFF_PROFILE_CREATE_FAILED" }, 400);
      }

      const { error: auditError } = await adminClient.from("audit_logs").insert({
        actor_auth_user_id: callerData.user.id, action: "staff_created", entity_type: "staff",
        entity_id: newStaff.id, details: { email, role },
      });
      if (auditError) {
        await adminClient.from("staff").delete().eq("id", newStaff.id);
        await adminClient.auth.admin.deleteUser(created.user.id);
        return respond({ error: "AUDIT_LOG_FAILED" }, 500);
      }
      return respond({ success: true, staff_id: newStaff.id });
    }

    return respond({ error: "INVALID_ACTION" }, 400);
  } catch {
    return respond({ error: "UNEXPECTED_SERVER_ERROR" }, 500);
  }
});
