// Supabase Edge Function: gemini-summarize
// ทำหน้าที่เป็น proxy ฝั่ง server สำหรับเรียก Google Gemini
// เพื่อให้ GEMINI_API_KEY ไม่ถูกส่งลงไปยัง browser ของผู้ใช้
//
// Deploy:  supabase functions deploy gemini-summarize
// การยืนยันตัวตน (JWT) เปิดอยู่โดยปริยาย → ต้อง login ก่อนเรียกได้
//
// Key มาจากไหน (ลำดับความสำคัญ):
//   1) ตัวแปรลับของ Function:  supabase secrets set GEMINI_API_KEY=AIza...
//   2) ตาราง system_settings (admin ตั้งผ่านหน้า Settings) อ่านด้วย service role

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const getGeminiApiKey = async (): Promise<string> => {
  // 1) จาก secret ของ function ก่อน (ปลอดภัยที่สุด ไม่แตะ DB)
  const fromSecret = Deno.env.get('GEMINI_API_KEY');
  if (fromSecret) return fromSecret;

  // 2) สำรอง: อ่านจาก system_settings ด้วย service role (bypass RLS)
  const url = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceRoleKey) {
    throw new Error('ไม่พบการตั้งค่า Gemini API Key (server)');
  }

  const admin = createClient(url, serviceRoleKey);
  const { data, error } = await admin
    .from('system_settings')
    .select('value')
    .eq('key', 'GEMINI_API_KEY')
    .single();

  if (error || !data || !data.value) {
    throw new Error(
      'ไม่พบการตั้งค่า Gemini API Key (โปรดให้ Admin ไปตั้งค่าที่เมนู Settings)',
    );
  }
  return data.value;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  try {
    const { prompt } = await req.json();
    if (!prompt || typeof prompt !== 'string') {
      return json({ error: 'ต้องระบุ prompt' }, 400);
    }

    const apiKey = await getGeminiApiKey();

    const url =
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent';
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // ส่ง key ผ่าน header แทน query string เพื่อไม่ให้ไปติดใน log/proxy
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3 },
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      return json(
        { error: errorData?.error?.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อกับ AI' },
        502,
      );
    }

    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      return json({ error: 'AI ไม่ได้ส่งผลลัพธ์กลับมา' }, 502);
    }

    return json({ text });
  } catch (err) {
    return json({ error: (err as Error).message || 'Internal error' }, 500);
  }
});
