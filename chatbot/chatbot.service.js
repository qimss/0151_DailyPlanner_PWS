const { GoogleGenAI } = require('@google/genai');

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim();
  if (!apiKey) {
    const error = new Error('GEMINI_API_KEY belum dikonfigurasi pada server.');
    error.status = 503;
    throw error;
  }
  return new GoogleGenAI({ apiKey });
}

function getChatModel() {
  const model =
    (process.env.GEMINI_CHAT_MODEL && process.env.GEMINI_CHAT_MODEL.trim()) ||
    (process.env.GEMINI_SLOT_MODEL && process.env.GEMINI_SLOT_MODEL.trim());

  if (!model) {
    const error = new Error('GEMINI_CHAT_MODEL atau GEMINI_SLOT_MODEL belum dikonfigurasi pada server.');
    error.status = 503;
    throw error;
  }
  return model;
}

function withTimeout(promise, ms = 15000) {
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

async function generateChatReply({ messages, context }) {
  const ai = getGeminiClient();
  const model = getChatModel();

  const systemInstruction = [
    'Kamu adalah DailyPlanner Assistant, asisten produktivitas dan jadwal pribadi mahasiswa.',
    'Jawab selalu dalam Bahasa Indonesia yang ramah, ringkas, jelas, dan mudah dibaca (boleh pakai bullet point atau bold seperlunya).',
    'Gunakan HANYA fakta dari data pengguna (JSON CONTEXT) berikut untuk menjawab pertanyaan tentang jadwal, rutinitas, tugas, target mingguan, atau evaluasi.',
    'Jika data yang diminta tidak ada di CONTEXT, katakan dengan jujur bahwa data tersebut belum tercatat.',
    `Waktu saat ini (WIB): ${context.current_time_wib.weekday}, ${context.current_time_wib.date} pukul ${context.current_time_wib.time}.`,
    '',
    'JSON CONTEXT:',
    JSON.stringify({
      user: context.user,
      routines: context.routines,
      tasks_window: context.tasks_window,
      pending_tasks: context.pending_tasks,
      weekly_goals: context.weekly_goals,
      weekly_evaluations: context.weekly_evaluations,
      monthly_evaluations: context.monthly_evaluations,
    }),
  ].join('\n');

  const contents = messages.slice(-12).map((msg) => ({
    role: msg.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: String(msg.content || '').trim() }],
  }));

  const response = await withTimeout(
    ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        temperature: 0.5,
        maxOutputTokens: 1024,
      },
    }),
    15000
  );

  const reply = (response && response.text ? response.text : '').trim();
  if (!reply) {
    const error = new Error('Respons dari Gemini AI kosong.');
    error.status = 502;
    throw error;
  }

  return reply;
}

module.exports = {
  generateChatReply,
};
