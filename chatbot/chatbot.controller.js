const { buildUserContext } = require('./chatbot.context');
const { generateChatReply } = require('./chatbot.service');

async function getContextSummary(req, res, next) {
  try {
    const context = await buildUserContext(req.user.id);
    if (!context) {
      return res.status(404).json({
        success: false,
        message: 'Pengguna tidak ditemukan.',
      });
    }

    return res.json({
      success: true,
      message: 'Ringkasan konteks chatbot berhasil diambil.',
      data: {
        current_time_wib: context.current_time_wib,
        nickname: context.user.nickname,
        summary: context.summary,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function chat(req, res, next) {
  try {
    const { messages } = req.body || {};

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Field messages wajib berupa array yang tidak kosong.',
      });
    }

    const normalized = messages
      .filter((m) => m && typeof m.content === 'string' && m.content.trim().length > 0)
      .slice(-20)
      .map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content.trim().slice(0, 2000),
      }));

    if (normalized.length === 0 || normalized[normalized.length - 1].role !== 'user') {
      return res.status(400).json({
        success: false,
        message: 'Pesan terakhir harus berasal dari user dan tidak boleh kosong.',
      });
    }

    const context = await buildUserContext(req.user.id);
    if (!context) {
      return res.status(404).json({
        success: false,
        message: 'Pengguna tidak ditemukan.',
      });
    }

    const reply = await generateChatReply({
      messages: normalized,
      context,
    });

    return res.json({
      success: true,
      message: 'Balasan AI berhasil dibuat.',
      data: {
        reply,
        current_time_wib: context.current_time_wib.iso,
        summary: context.summary,
      },
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
      });
    }
    return next(error);
  }
}

module.exports = {
  getContextSummary,
  chat,
};
