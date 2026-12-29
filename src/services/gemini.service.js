const { GoogleGenAI, Type, ThinkingLevel } = require('@google/genai');

const slotRecommendationSchema = {
  type: Type.OBJECT,
  properties: {
    recommendations: {
      type: Type.ARRAY,
      description: 'Maksimal 3 opsi slot waktu terbaik dari free_slots yang tersedia',
      maxItems: 3,
      items: {
        type: Type.OBJECT,
        properties: {
          start_time: { type: Type.STRING, description: 'Format HH:MM, misal 09:00' },
          end_time: { type: Type.STRING, description: 'Format HH:MM, sesuai durasi' },
          ai_reasoning: {
            type: Type.STRING,
            description: 'Alasan singkat maksimal 20 kata dalam Bahasa Indonesia natural dan jelas',
          },
        },
        required: ['start_time', 'end_time', 'ai_reasoning'],
      },
    },
  },
  required: ['recommendations'],
};

const monthlyEvaluationSchema = {
  type: Type.OBJECT,
  properties: {
    trend_status: {
      type: Type.STRING,
      enum: ['UP', 'DOWN', 'STABLE'],
      description: 'Tren produktivitas keseluruhan dibanding bulan sebelumnya',
    },
    ai_feedback: {
      type: Type.STRING,
      description:
        'Narasi evaluasi Bahasa Indonesia terstruktur dengan 4 bagian: Kondisi Umum, Kekuatan Utama, Yang Perlu Diperbaiki, dan Saran Konkret Bulan Depan',
    },
  },
  required: ['trend_status', 'ai_feedback'],
};

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    const error = new Error('GEMINI_API_KEY belum dikonfigurasi pada server.');
    error.status = 503;
    throw error;
  }
  return new GoogleGenAI({ apiKey: apiKey.trim() });
}

function withTimeout(promise, ms = 8000) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error('Permintaan ke Gemini AI melebihi batas waktu.');
      err.status = 504;
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

async function recommendOrRescheduleSlots(payload, mode = 'recommend') {
  const ai = getGeminiClient();
  const model = process.env.GEMINI_SLOT_MODEL && process.env.GEMINI_SLOT_MODEL.trim();
  if (!model) {
    const error = new Error('GEMINI_SLOT_MODEL belum dikonfigurasi pada server.');
    error.status = 503;
    throw error;
  }

  const systemInstruction = [
    'Kamu adalah asisten manajemen waktu mahasiswa (DailyPlanner).',
    'Aturan ketat:',
    '1. HANYA pilih rentang waktu yang berada sepenuhnya di dalam daftar "free_slots" yang diberikan.',
    '2. Selisih start_time dan end_time HARUS tepat sama dengan "duration_minutes".',
    '3. Prioritas kategori:',
    '   - "Tugas Kampus" & "Belajar Mandiri": prioritaskan jam produktif user dan kedekatan deadline.',
    '   - "Lari" & "Hiburan Pribadi": tempatkan di luar jam puncak produktif jika tersedia.',
    '4. Berikan maksimal 3 opsi terbaik, diurutkan dari yang paling direkomendasikan.',
    '5. Tulis "ai_reasoning" singkat (maksimal 20 kata) dalam Bahasa Indonesia natural.',
  ].join('\n');

  const response = await withTimeout(
    ai.models.generateContent({
      model,
      contents: JSON.stringify({ mode, ...payload }),
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: slotRecommendationSchema,
        maxOutputTokens: 1024,
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
      },
    }),
    8000
  );

  const rawText = (response && response.text ? response.text : '').trim();
  if (!rawText) {
    const error = new Error('Respons dari Gemini AI kosong.');
    error.status = 502;
    throw error;
  }

  return JSON.parse(rawText);
}

async function generateMonthlyEvaluation(recapData) {
  const ai = getGeminiClient();
  const model = process.env.GEMINI_EVAL_MODEL && process.env.GEMINI_EVAL_MODEL.trim();
  if (!model) {
    const error = new Error('GEMINI_EVAL_MODEL belum dikonfigurasi pada server.');
    error.status = 503;
    throw error;
  }

  const systemInstruction = [
    'Kamu adalah mentor produktivitas mahasiswa di aplikasi DailyPlanner.',
    'Analisis data aktivitas, tingkat penyelesaian (completion_rate), dan rekap 3 bulan terakhir.',
    'Aturan wajib:',
    '1. Tentukan trend_status ("UP", "DOWN", atau "STABLE") berdasarkan perbandingan total_score dan completion_rate.',
    '2. Tulis ai_feedback dalam Bahasa Indonesia yang jelas, objektif, dan actionable dengan 4 bagian bernomor/judul:',
    '   - Kondisi Umum: ringkasan tren produktivitas dibanding bulan lalu.',
    '   - Kekuatan Utama: pola konsistensi atau pencapaian terbaik berdasarkan data aktivitas.',
    '   - Yang Perlu Diperbaiki: kendala spesifik (misal tugas terlambat, tidak mengumpulkan, atau overtime hiburan).',
    '   - Saran Konkret Bulan Depan: 2-3 langkah praktis yang langsung bisa diterapkan.',
    '3. Jangan menyebut kata "pilar" atau skor mentah per pilar; fokus pada aktivitas nyata dan progres mahasiswa.',
  ].join('\n');

  const response = await withTimeout(
    ai.models.generateContent({
      model,
      contents: JSON.stringify(recapData),
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: monthlyEvaluationSchema,
        maxOutputTokens: 1536,
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.MEDIUM,
        },
      },
    }),
    30000
  );

  const rawText = (response && response.text ? response.text : '').trim();
  if (!rawText) {
    const error = new Error('Respons evaluasi dari Gemini AI kosong.');
    error.status = 502;
    throw error;
  }

  return JSON.parse(rawText);
}

module.exports = {
  recommendOrRescheduleSlots,
  generateMonthlyEvaluation,
};
