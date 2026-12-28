const STORAGE_KEYS = {
  accessToken: 'dp_chat_access_token',
  refreshToken: 'dp_chat_refresh_token',
};

const loginView = document.getElementById('loginView');
const chatView = document.getElementById('chatView');
const loginForm = document.getElementById('loginForm');
const identifierInput = document.getElementById('identifierInput');
const passwordInput = document.getElementById('passwordInput');
const loginError = document.getElementById('loginError');
const loginBtn = document.getElementById('loginBtn');

const contextStatus = document.getElementById('contextStatus');
const chatMessages = document.getElementById('chatMessages');
const chatForm = document.getElementById('chatForm');
const chatInput = document.getElementById('chatInput');
const sendBtn = document.getElementById('sendBtn');
const resetBtn = document.getElementById('resetBtn');
const logoutBtn = document.getElementById('logoutBtn');

const initialWelcomeHtml = chatMessages.innerHTML;
let history = [];
let isSending = false;

function getAccessToken() {
  return localStorage.getItem(STORAGE_KEYS.accessToken) || '';
}

function getRefreshToken() {
  return localStorage.getItem(STORAGE_KEYS.refreshToken) || '';
}

function saveTokens(accessToken, refreshToken) {
  if (accessToken) localStorage.setItem(STORAGE_KEYS.accessToken, accessToken);
  if (refreshToken) localStorage.setItem(STORAGE_KEYS.refreshToken, refreshToken);
}

function clearTokens() {
  localStorage.removeItem(STORAGE_KEYS.accessToken);
  localStorage.removeItem(STORAGE_KEYS.refreshToken);
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderMarkdownLite(raw) {
  const escaped = escapeHtml(raw);
  const lines = escaped.split('\n');
  let html = '';
  let inList = false;

  for (const line of lines) {
    const bullet = line.match(/^\s*[-*]\s+(.*)$/);
    if (bullet) {
      if (!inList) {
        html += '<ul>';
        inList = true;
      }
      html += `<li>${formatInline(bullet[1])}</li>`;
    } else {
      if (inList) {
        html += '</ul>';
        inList = false;
      }
      if (line.trim() === '') {
        html += '<br />';
      } else {
        html += `<div>${formatInline(line)}</div>`;
      }
    }
  }
  if (inList) html += '</ul>';
  return html;
}

function formatInline(line) {
  return line
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

async function refreshAccessToken() {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;

  const res = await fetch('/api/auth/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });
  if (!res.ok) return false;

  const json = await res.json();
  if (json?.data?.accessToken) {
    saveTokens(json.data.accessToken, json.data.refreshToken);
    return true;
  }
  return false;
}

async function apiFetch(url, options = {}, retry = true) {
  const headers = {
    ...(options.headers || {}),
    Authorization: `Bearer ${getAccessToken()}`,
  };
  const res = await fetch(url, { ...options, headers });

  if (res.status === 401 && retry) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      return apiFetch(url, options, false);
    }
    showLogin();
  }
  return res;
}

function showLogin() {
  clearTokens();
  history = [];
  chatView.classList.add('hidden');
  loginView.classList.remove('hidden');
}

function showChat() {
  loginView.classList.add('hidden');
  chatView.classList.remove('hidden');
  loadContextSummary();
}

async function loadContextSummary() {
  contextStatus.textContent = 'Memuat konteks database...';
  try {
    const res = await apiFetch('/api/chatbot/context');
    if (!res.ok) {
      contextStatus.textContent = 'Gagal memuat konteks database';
      return;
    }
    const json = await res.json();
    const { nickname, summary, current_time_wib } = json.data;
    contextStatus.textContent = `${nickname} • ${summary.routines} rutinitas, ${summary.pending_tasks} tugas aktif, ${summary.weekly_goals} target • ${current_time_wib.time} WIB`;
  } catch {
    contextStatus.textContent = 'Tidak dapat terhubung ke server';
  }
}

function clearWelcome() {
  const welcome = chatMessages.querySelector('.welcome-box');
  if (welcome) welcome.remove();
}

function appendMessage(role, content, extraClass = '') {
  clearWelcome();
  const row = document.createElement('div');
  row.className = `message-row ${role}`;
  const bubble = document.createElement('div');
  bubble.className = `bubble ${extraClass}`.trim();

  if (role === 'user') {
    bubble.textContent = content;
  } else {
    bubble.innerHTML = renderMarkdownLite(content);
  }

  row.appendChild(bubble);
  chatMessages.appendChild(row);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return bubble;
}

function bindQuickPrompts() {
  chatMessages.querySelectorAll('.chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const prompt = btn.getAttribute('data-prompt');
      if (prompt) sendMessage(prompt);
    });
  });
}

async function sendMessage(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed || isSending) return;

  isSending = true;
  sendBtn.disabled = true;
  chatInput.value = '';
  chatInput.style.height = 'auto';

  history.push({ role: 'user', content: trimmed });
  appendMessage('user', trimmed);
  const typingBubble = appendMessage('assistant', 'Sedang berpikir...', 'typing');

  try {
    const res = await apiFetch('/api/chatbot/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: history }),
    });

    const json = await res.json().catch(() => ({}));
    typingBubble.classList.remove('typing');

    if (!res.ok) {
      typingBubble.classList.add('error');
      typingBubble.textContent = json.message || 'Gagal mendapatkan balasan dari AI.';
      history.pop();
      return;
    }

    const reply = json.data?.reply || 'Respons kosong.';
    typingBubble.innerHTML = renderMarkdownLite(reply);
    history.push({ role: 'assistant', content: reply });

    if (json.data?.summary) {
      const s = json.data.summary;
      contextStatus.textContent = `Konteks aktif: ${s.routines} rutinitas, ${s.pending_tasks} tugas aktif, ${s.weekly_goals} target`;
    }
  } catch {
    typingBubble.classList.remove('typing');
    typingBubble.classList.add('error');
    typingBubble.textContent = 'Terjadi kesalahan koneksi ke server.';
    history.pop();
  } finally {
    isSending = false;
    sendBtn.disabled = false;
    chatMessages.scrollTop = chatMessages.scrollHeight;
    chatInput.focus();
  }
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginError.classList.add('hidden');
  loginBtn.disabled = true;
  loginBtn.textContent = 'Memproses...';

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: identifierInput.value.trim(),
        password: passwordInput.value,
      }),
    });
    const json = await res.json().catch(() => ({}));

    if (!res.ok || !json?.data?.accessToken) {
      loginError.textContent = json.message || 'Login gagal. Periksa kembali akun kamu.';
      loginError.classList.remove('hidden');
      return;
    }

    saveTokens(json.data.accessToken, json.data.refreshToken);
    passwordInput.value = '';
    showChat();
  } catch {
    loginError.textContent = 'Gagal terhubung ke server.';
    loginError.classList.remove('hidden');
  } finally {
    loginBtn.disabled = false;
    loginBtn.textContent = 'Masuk ke Chatbot';
  }
});

chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  sendMessage(chatInput.value);
});

chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage(chatInput.value);
  }
});

chatInput.addEventListener('input', () => {
  chatInput.style.height = 'auto';
  chatInput.style.height = `${Math.min(chatInput.scrollHeight, 130)}px`;
});

resetBtn.addEventListener('click', () => {
  history = [];
  chatMessages.innerHTML = initialWelcomeHtml;
  bindQuickPrompts();
});

logoutBtn.addEventListener('click', async () => {
  const refreshToken = getRefreshToken();
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
  } catch {
    // Abaikan error logout
  }
  showLogin();
});

bindQuickPrompts();
if (getAccessToken()) {
  showChat();
}
