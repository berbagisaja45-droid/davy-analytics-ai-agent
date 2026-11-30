import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const auth = req.headers.get("Authorization") || "";
    const token = auth.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Login diperlukan." }, 401);
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    if (userError || !userData.user) return json({ error: "Sesi tidak valid." }, 401);
    const body = await req.json().catch(() => ({}));
    const message = String(body.message || "").trim();
    if (!message || message.length > 6000) return json({ error: "Pesan wajib diisi (maksimal 6.000 karakter)." }, 400);
    const key = Deno.env.get("OPENAI_API_KEY");
    if (!key) return json({ error: "Secret OPENAI_API_KEY belum dipasang pada Edge Function." }, 500);
    const model = Deno.env.get("OPENAI_MODEL") || "gpt-4.1-mini";
    const prompt = "Anda adalah DAVY, asisten kantor AI berbahasa Indonesia. Bantu pengguna merencanakan, menganalisis, menulis, dan memecah pekerjaan menjadi langkah-langkah. Jujur tentang kemampuan: Anda tidak dapat mengoperasikan komputer, membuka file lokal, mengirim email, atau menjalankan aplikasi kecuali ada tool/worker yang benar-benar terhubung. Jangan mengklaim tugas eksternal telah selesai. Untuk tindakan berisiko seperti mengirim pesan, menghapus data, atau transaksi, minta persetujuan eksplisit. Jawab ringkas dan actionable.";
    const ai = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, instructions: prompt, input: message, max_output_tokens: 700 }),
    });
    const result = await ai.json();
    if (!ai.ok) return json({ error: result.error?.message || "Permintaan AI gagal." }, 502);
    const reply = (result.output || []).flatMap((item: any) => item.content || [])
      .filter((item: any) => item.type === "output_text").map((item: any) => item.text).join("\n").trim();
    if (!reply) return json({ error: "Model tidak mengembalikan teks." }, 502);
    const { error: saveError } = await supabase.from("davy_office_chat").insert([
      { user_id: userData.user.id, role: "user", content: message },
      { user_id: userData.user.id, role: "assistant", content: reply },
    ]);
    if (saveError) console.error("Chat save error", saveError.message);
    return json({ reply, saved: !saveError });
  } catch (e) {
    console.error(e);
    return json({ error: "Kesalahan server. Periksa log Edge Function." }, 500);
  }
});