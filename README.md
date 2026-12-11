# Festify — Website Informasi Event Interaktif Berbasis Multimedia

React + Vite + CSS murni · Supabase (PostgreSQL, Auth, Storage, RLS) · Google Maps/Places.

## Menjalankan

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # produksi → dist/
```

Isi `.env.local` dari `.env.example`. `VITE_SUPABASE_URL` cukup URL project (`https://xxxx.supabase.co`), **tanpa** `/rest/v1`.

## Status data

Tampilan sudah final sesuai desain Figma. Data saat ini masih dari `src/services/preview/` (in-memory, kembali ke awal setiap refresh), supaya semua halaman bisa dicoba tanpa backend. Tidak ada banner atau notifikasi "mode pratinjau" yang tampil di layar.

Akun untuk mencoba (password apa saja): `rani@contoh.id` (user), `halo@nadanusantara.id` (organizer), `admin@festify.id` (admin).

## Menghubungkan ke Supabase

Semua halaman hanya memanggil fungsi di `src/services/*.js` dan `src/context/AuthContext.jsx`. Untuk menyambung ke API:

1. Ganti isi fungsi di tiap service dengan query `supabase` dari `src/lib/supabaseClient.js`. Nama fungsi, parameter, dan bentuk data yang dikembalikan dipertahankan, sehingga halaman tidak perlu diubah. Komentar di atas tiap file service menyebut tabel/RPC yang dipakai.
2. Ganti `AuthContext.jsx` dengan Supabase Auth (`signInWithPassword`, `signUp`, `signInWithOAuth`, `resetPasswordForEmail`, `updateUser`, `onAuthStateChange`). Role selalu dibaca dari tabel `profiles`.
3. Ganti `storageService.js` dengan upload ke bucket `avatars` dan `event-media`.
4. Setelah semuanya tersambung, hapus folder `src/services/preview/`.

## Design system (Figma)

| Token | Nilai | Pemakaian |
|---|---|---|
| Plum `--c-plum-900` | `#260E44` | Sidebar organizer, tombol filter aktif, kartu KPI utama |
| Magenta `--accent` | `#C2185B` | Tombol Cari, Buat event baru, Simpan, ikon aktif |
| Violet `--primary` | `#7A0BC0` | Beli Tiket, Masuk, Kirim Ulasan, tautan |
| Amber `--c-amber-400` | `#F5B041` | Batang grafik, rating, Upgrade paket |
| Maroon `--c-maroon-700` | `#681332` | Kartu Audience Insight |
| Gradien CTA | `#C2185B → #6B1A3A` | Tombol Beli Sekarang di kartu event |
| Latar | `#FFFFFF` / `#F8F7FA` | Halaman publik / dashboard & detail |

- **Tipografi:** Playfair Display (judul halaman publik), Poppins (dashboard, kartu event), Inter (teks), Fraunces (wordmark `festify` di dashboard).
- **Kartu event:** `components/event/EventCard.jsx`, `layout="wide"` (beranda, event serupa, manajemen event) atau `layout="tall"` (halaman jelajah).
- **Dashboard:** `layouts/DashboardLayout.jsx` (rail plum + header putih) dipakai organizer dan admin. Widget KPI, grafik kombinasi, dan kartu insight ada di `components/dashboard/DashWidgets.jsx`.
- File gaya: `src/styles/tokens.css`, `components.css`, `layouts.css`, `pages.css`.

## Struktur

```
src/
├─ components/ui/         Button, Field, Badge, Modal, States, Pagination, Tabs, StarRating, Avatar, Logo, Poster, ...
├─ components/event/      EventCard, FilterPanel, Gallery, ReviewSection, PlaceSearch, CategoryIcon
├─ components/dashboard/  DashWidgets (KPI, grafik, insight, rentang tanggal)
├─ components/layout/     Navbar, UserMenu, Footer
├─ layouts/               PublicLayout, AuthLayout, DashboardLayout
├─ routes/                AppRoutes, ProtectedRoute / RoleRoute / GuestRoute
├─ context/               AuthContext, ToastContext, FavoritesContext
├─ services/              catalog, event, review, favorite, notification, stats, admin, profile, storage
├─ lib/                   supabaseClient, googleMaps
├─ utils/                 format, validators, datetime, slugify, errors, constants
└─ pages/                 public/, auth/, user/, organizer/ (+ eventForm/), admin/
```

## Halaman organizer

| Menu | Route | Isi |
|---|---|---|
| Beranda | `/organizer` | KPI, grafik views & klik tiket, insight, tabel event |
| Event | `/organizer/events` | Kartu event, filter status, modal Edit event, arsip/batal/hapus |
| Tiket | `/organizer/tickets` | Tautan tiket resmi, klik tiket, dan CTR per event |
| Audiens | `/organizer/reviews` | Ulasan, balas/edit/hapus balasan |
| Laporan | `/organizer/analytics` | Analitik lengkap per event |
| Profil (ikon ⚙) | `/organizer/profile` | Profil penyelenggara |

Editor lengkap event (rundown, pengisi acara, media, peta, harga, tiket) tetap di `/organizer/events/new` dan `/organizer/events/:id/edit`.
