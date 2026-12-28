# DailyPlanner API

Backend REST API untuk aplikasi **DailyPlanner** yang dibangun sebagai Project Akhir (UCP 3) mata kuliah **Pengembangan Web Service**.

- **Nama:** Muhammad Rasyid Ridha Aqimuddin
- **NIM:** 20240140151
- **Repository:** `0151_DailyPlanner_PWS`
- **Teknologi:** Node.js, Express.js, PostgreSQL, Sequelize ORM, JWT (`jsonwebtoken`), `bcryptjs`, Joi, Swagger UI (`swagger-ui-express`), dan Gemini AI (`@google/genai`).

## Progress Mingguan

| Minggu | Tanggal | Progress | Status |
|---|---|---|---|
| Minggu 1 | 22 Desember 2026 | - Inisialisasi konfigurasi project dan dependencies<br>- Konfigurasi koneksi PostgreSQL dengan Sequelize<br>- Menambahkan model `User` dan `Routine` beserta relasinya<br>- Menambahkan utility JWT serta middleware autentikasi dan validasi<br>- Implementasi endpoint autentikasi (`check-email`, `register`, `login`, `refresh`, `logout`) dan manajemen profil pengguna<br>- Implementasi endpoint CRUDS (Create, Read, Update, Delete, Search) untuk rutinitas harian (`Routine`)<br>- Menambahkan struktur awal dokumentasi Swagger | Selesai |
| Minggu 2 | 28 Desember 2026 | - Merapikan penamaan file middleware, validator, controller, dan route menjadi format dot-case<br>- Memperbarui validasi tipe token JWT dan dukungan `JWT_REFRESH_SECRET` terpisah<br>- Menambahkan model `Task`, `WeeklyGoal`, `WeeklyEvaluation`, `MonthlyEvaluation`, dan `RevokedToken` beserta relasinya<br>- Memperbarui endpoint autentikasi (pencabutan refresh token berbasis database) dan rutinitas harian<br>- Implementasi endpoint CRUDS dan timeline untuk fitur `Task`<br>- Implementasi endpoint CRUDS untuk fitur `WeeklyGoal`<br>- Implementasi endpoint evaluasi mingguan dan bulanan (`Evaluation`)<br>- Integrasi Gemini AI untuk rekomendasi slot, penjadwalan ulang, serta manajemen tugas AI (`GET`, `POST`, `PUT`, `DELETE`, `search`)<br>- Menambahkan dependency `swagger-ui-express`, spesifikasi `openapi.json`, dan memasang Swagger UI di `/api-docs` | Selesai |

## Fitur & Ringkasan Endpoint

Semua endpoint (kecuali `/api/health` dan endpoint publik `/api/auth`) dilindungi middleware autentikasi **JWT Bearer Token**.

| Prefix | Fitur | Operasi Utama |
|---|---|---|
| `/api/health` | Health check | `GET /` |
| `/api/auth` | Autentikasi & profil | `GET /check-email`, `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `GET /profile`, `PUT /profile`, `DELETE /account` |
| `/api/routines` | Rutinitas harian (CRUDS) | `GET /` (filter & `?search=`), `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` |
| `/api/tasks` | Tugas/aktivitas harian (CRUDS) | `GET /` (filter & `?search=`), `GET /:id`, `POST /`, `PUT /:id`, `PATCH /:id/complete`, `DELETE /:id` |
| `/api/timeline` | Timeline harian | `GET /?date=YYYY-MM-DD` |
| `/api/goals` | Target mingguan (CRUDS) | `GET /` (filter & `?search=`), `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` |
| `/api/evaluations` | Evaluasi mingguan & bulanan | `GET /weekly`, `POST /weekly/calculate`, `GET /monthly` (`?search=`), `GET /monthly/current`, `GET /monthly/:id`, `DELETE /monthly/:id` |
| `/api/ai` | Rekomendasi & penjadwalan ulang AI (CRUDS) | `GET /tasks` (filter & `?search=`), `POST /recommend-slots`, `PUT /reschedule`, `DELETE /tasks/:id` |

## Menjalankan di Lokal

1. Pastikan Node.js dan PostgreSQL sudah terpasang, lalu buat database (default: `dailyplanner_db`).
2. Jalankan `npm ci` (atau `npm install`).
3. Salin `.env.example` menjadi `.env`, lalu sesuaikan nilainya (`DB_*`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, serta `GEMINI_API_KEY` untuk fitur AI).
4. Jalankan server:
   - Mode produksi: `npm start`
   - Mode pengembangan: `npm run dev`
5. Buka dokumentasi dan cek status server:
   - Swagger UI: `http://localhost:3000/api-docs`
   - OpenAPI JSON: `http://localhost:3000/api-docs.json`
   - Health check: `http://localhost:3000/api/health`

## Pengujian melalui Swagger UI

1. Buka `POST /api/auth/register`, klik **Try it out**, isi data pengguna, lalu **Execute**.
2. Buka `POST /api/auth/login`, masukkan kredensial yang sama, kemudian salin nilai `accessToken` dari response.
3. Klik tombol **Authorize** di kanan atas, tempel token (tanpa awalan `Bearer `), klik **Authorize**, lalu **Close**.
4. Uji endpoint terproteksi sesuai kebutuhan. Contoh payload untuk `POST /api/routines`:

```json
{
  "title": "Kuliah Pengembangan Web Service",
  "category": "Kuliah",
  "day_of_week": "Senin",
  "start_time": "08:00",
  "end_time": "10:00",
  "location": "Ruang D.2.1"
}
```

Contoh payload untuk `POST /api/tasks`:

```json
{
  "title": "Mengerjakan dokumentasi Swagger",
  "category": "Tugas Kampus",
  "scheduled_date": "2026-12-28",
  "start_time": "14:00",
  "end_time": "15:30",
  "deadline": "2026-12-30T23:59:00Z"
}
```

## Deployment Vercel

*Belum di-deploy.* Saat deployment ke Vercel dan PostgreSQL cloud (Supabase):

- Konfigurasikan environment variables sesuai `.env.example`: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `GEMINI_API_KEY`, `GEMINI_SLOT_MODEL`, `GEMINI_EVAL_MODEL`.
- Express app diekspor melalui `module.exports = app` pada `src/app.js`.
- Setelah deployment aktif, dokumentasi dapat diakses di `https://<domain-vercel>/api-docs` dan `https://<domain-vercel>/api-docs.json`.

## Struktur File Penting

- `src/app.js`: konfigurasi Express, Swagger UI, pendaftaran seluruh route, serta error handler 404/500.
- `src/server.js`: koneksi PostgreSQL, sinkronisasi model Sequelize, dan listener lokal.
- `src/config/database.js`: konfigurasi koneksi Sequelize ke PostgreSQL.
- `src/models/`: definisi 7 model (`User`, `Routine`, `Task`, `WeeklyGoal`, `WeeklyEvaluation`, `MonthlyEvaluation`, `RevokedToken`) dan relasinya di `index.js`.
- `src/middleware/`: autentikasi JWT (`auth.middleware.js`) dan validasi Joi (`validate.middleware.js`).
- `src/controllers/`, `src/routes/`, `src/validators/`: pemisahan logika endpoint, routing, dan validasi input untuk setiap fitur.
- `src/services/gemini.service.js`: integrasi dengan Gemini API.
- `src/docs/openapi.json` & `src/docs/swagger.js`: spesifikasi OpenAPI dan konfigurasi Swagger UI.
- `.env.example`: contoh konfigurasi environment tanpa kredensial asli.

## Catatan & Batas Pengujian

- File `.env` dan folder `node_modules/` diabaikan oleh `.gitignore` dan tidak diunggah ke GitHub.
- Pencabutan refresh token sudah disimpan di tabel database (`RevokedToken`).
- Fitur **authorization berbasis role**, konfigurasi SSL Supabase / `vercel.json`, dan automated test belum ditambahkan pada tahap ini.
