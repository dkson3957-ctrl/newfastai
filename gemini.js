// دالة Vercel: /api/gemini — وسيط بين صفحة المساعد وGemini
// المفتاح يُحفظ في إعدادات Vercel باسم GEMINI_API_KEY ولا يُكتب في أي ملف.

const ALLOWED_MODELS = ['gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-3.5-flash-lite', 'gemini-3.8-flash'];
const MAX_OUTPUT_TOKENS = 1800;
const MAX_BODY_CHARS = 60000;

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');

  if (req.method !== 'POST') return res.status(405).send(JSON.stringify({ error: { message: 'Method not allowed' } }));

  // نقبل الطلبات القادمة من نفس الموقع فقط (يعمل مع رابط vercel.app ومع أي نطاق خاص تضيفه لاحقاً)
  const origin = req.headers.origin;
  if (origin) {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    let same = false;
    try { same = new URL(origin).host === host; } catch (_) {}
    if (!same) return res.status(403).send(JSON.stringify({ error: { message: 'Forbidden origin' } }));
  }

  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).send(JSON.stringify({ error: { message: 'GEMINI_API_KEY غير مضبوط في إعدادات Vercel' } }));

  let payload = req.body;
  if (typeof payload === 'string') { try { payload = JSON.parse(payload); } catch (_) { payload = null; } }
  const { model, body } = payload || {};
  if (!ALLOWED_MODELS.includes(model) || !body || typeof body !== 'object') {
    return res.status(400).send(JSON.stringify({ error: { message: 'Bad request' } }));
  }
  if (JSON.stringify(body).length > MAX_BODY_CHARS) {
    return res.status(413).send(JSON.stringify({ error: { message: 'Request too large' } }));
  }
  body.generationConfig = {
    ...(body.generationConfig || {}),
    maxOutputTokens: Math.min(Number(body.generationConfig && body.generationConfig.maxOutputTokens) || MAX_OUTPUT_TOKENS, MAX_OUTPUT_TOKENS),
  };

  try {
    const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
    });
    const text = await upstream.text();
    return res.status(upstream.status).send(text);
  } catch (_) {
    return res.status(502).send(JSON.stringify({ error: { message: 'تعذر وصول الخادم إلى Gemini' } }));
  }
};
