import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error("Supabase configuration is missing");
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

export type AppRole = "customer" | "operator" | "admin";

export interface Profile {
  id: string;
  full_name: string | null;
  phone: string | null;
  role: AppRole;
  created_at: string;
  updated_at: string;
}

export interface Branch {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  is_open: boolean;
}

export interface MenuCategory {
  id: string;
  name: string;
  sort_order: number;
}

export interface MenuItem {
  id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  is_available: boolean;
}

export interface Order {
  id: string;
  user_id: string;
  branch_id: string | null;
  status: "pending" | "preparing" | "ready" | "completed" | "cancelled";
  total_price: number;
  note: string | null;
  created_at: string;
}

export interface StaffOrder {
  id: string;
  user_id: string;
  full_name: string | null;
  branch_name: string | null;
  status: Order["status"];
  total_price: number;
  note: string | null;
  created_at: string;
}
