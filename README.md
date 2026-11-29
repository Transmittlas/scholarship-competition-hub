# MATCH

Satu folder, dua aplikasi:

```
frontend/       Next.js (port 3000): halaman auth dan student
backend/        Fastify + PostgreSQL (port 4000): modul M1-M8
docs/           backend-api.md (daftar endpoint dan aturan backend)
scripts/        setup.mjs (buat file .env) dan dev.mjs (jalankan keduanya)
.env.example    contoh konfigurasi untuk keduanya
tsconfig.base.json   opsi TypeScript bersama
package.json    npm workspaces: frontend + backend
```

Frontend dan backend tetap proyek terpisah (masing-masing punya `package.json` dan `tsconfig.json`), tetapi `node_modules` dan `package-lock.json` dipakai bersama lewat npm workspaces. Frontend memanggil backend lewat `NEXT_PUBLIC_API_BASE_URL`, dengan sesi cookie `HttpOnly`.

## Menjalankan (Node 22+, PostgreSQL berjalan)

Jalankan dari terminal yang sama dengan PostgreSQL-nya. Di WSL, pakai Node di dalam WSL.

```bash
createdb match          # sekali saja, atau lewat psql / pgAdmin
npm install             # di root: satu node_modules dan satu package-lock.json
npm run setup           # membuat backend/.env dan frontend/.env.local dari .env.example
```

Edit `backend/.env`: sesuaikan `DATABASE_URL` dan isi `ADMIN_EMAIL` serta `ADMIN_PASSWORD`. Lalu:

```bash
npm run seed            # migrasi + document types + admin (data contoh: SEED_DEMO=1 npm run seed)
npm run dev             # backend :4000 dan frontend :3000 sekaligus, Ctrl+C menghentikan keduanya
```

Buka `http://127.0.0.1:3000`. Pakai hostname yang konsisten (`127.0.0.1` atau `localhost`), jangan dicampur.

Tes cepat backend: `curl http://127.0.0.1:4000/health` (harus `{"status":"ok"}`).
Tanpa `RESEND_API_KEY`, link verifikasi email dicetak di log backend (baris berawalan `[backend]`).

`npm run setup` tidak pernah menimpa `.env` yang sudah ada. Kalau kamu sudah punya `.env` lama, salin ke `backend/.env`.

## Perintah root

| Perintah | Fungsi |
|---|---|
| `npm run dev` | backend dan frontend bersamaan |
| `npm run dev:backend` / `dev:frontend` | satu per satu |
| `npm run migrate` / `seed` | skema dan data awal |
| `npm run typecheck` | tsc backend dan frontend |
| `npm test` | tes backend (butuh `TEST_DATABASE_URL`; schema `public` database itu dihapus, jangan arahkan ke database `match`) |

## Status integrasi

- Auth dan contributor (`/auth/*`, `/contributors/*`): frontend dan backend sudah cocok.
- `frontend/src/lib/api-client.ts` sudah mendukung `PUT`, `PATCH`, dan `DELETE`.
- Halaman student masih memakai `StudentPreviewProvider` (localStorage) dan belum memanggil `/me/*` dan `/opportunities`.
