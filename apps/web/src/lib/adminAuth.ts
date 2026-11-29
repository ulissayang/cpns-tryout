
import { supabase } from "./supabase";

export async function getAdminAccessToken(): Promise<string> {
  if (!supabase) {
    throw new Error("Supabase belum dikonfigurasi.");
  }

  let { data, error } = await supabase.auth.getSession();

  if (error) {
    throw new Error(`Gagal membaca sesi Supabase: ${error.message}`);
  }

  if (!data.session) {
    const refreshed = await supabase.auth.refreshSession();

    if (refreshed.error) {
      throw new Error(
        `Gagal memperbarui sesi: ${refreshed.error.message}`
      );
    }

    data = refreshed.data;
  }

  const accessToken = data.session?.access_token;

  if (!accessToken) {
    throw new Error(
      "Access token tidak ditemukan. Silakan login kembali."
    );
  }

  return accessToken;
}
