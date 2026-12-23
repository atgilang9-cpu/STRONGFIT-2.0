# StrongFit 2.0

Aplikasi web latihan beban berbahasa Indonesia: program otomatis/manual, kalkulator 1RM, pencatatan set, timer istirahat, grafik progres, dan rekomendasi progressive overload (tidak pernah diterapkan otomatis).

## Stack (dan penyimpangan dari prompt)
Prompt menyarankan Next.js + Tailwind + Recharts. Di lingkungan pembuatan, instalasi paket (npm/pip) diblokir, jadi aplikasi ini dibuat sebagai **SPA statis tanpa build**: JavaScript ES modules, CSS tulisan tangan, Chart.js dan supabase-js dari CDN. Tetap bisa di-deploy ke Vercel sebagai file statis. Fungsi sesuai prompt; hanya teknologinya berbeda.

## Alur penggunaan
1. Daftar, isi profil, lalu isi **1RM acuan** (boleh dilewati dan diisi nanti).
2. **Program Latihan → Program baru**: pilih **Rekomendasi** (pilih jenis tiap hari: Full Body, Upper, Lower, Push, Pull, Legs, atau fokus satu otot; aplikasi menyusun gerakan, set, rep, beban dari 1RM, beserta penjelasan dan cara melakukan) atau **Manual** (susun sendiri; tiap hari bisa diisi rekomendasi).
3. **Workout**: tiap gerakan punya stopwatch (**Mulai gerakan** / **Selesai gerakan**; mulai otomatis saat set pertama selesai, pindah gerakan menghentikan yang sebelumnya) dan timer istirahat otomatis setelah tiap set.

## Ekspor laporan
Di menu **Riwayat** (tombol pintas dari **Progress**): pilih rentang waktu, lalu unduh **CSV detail set** (satu baris per set), **CSV ringkasan per gerakan**, atau **laporan PDF** (dialog cetak browser, pilih "Simpan sebagai PDF"). Pemisah CSV bisa titik koma (Excel Indonesia) atau koma (Google Sheets). Teks yang diawali `= + - @` diberi tanda kutip agar tidak dijalankan sebagai rumus.

## Setup Supabase
1. Buat proyek di https://supabase.com.
2. Buka **SQL Editor**, tempel isi `supabase/schema.sql`, jalankan (aman diulang).
3. Buka **Project Settings → API**, salin *Project URL* dan *anon public key* ke `js/config.js`.
   **Jangan pernah** memakai `service_role` key di sisi klien.
4. **Authentication → URL Configuration**: isi *Site URL* dengan alamat aplikasi dan tambahkan ke *Redirect URLs* (diperlukan untuk reset password).
5. Jika aplikasi dipasang di internet (Netlify/Vercel), **Site URL** dan **Redirect URLs** harus berisi alamat situs itu; kalau tidak, tautan di email konfirmasi/reset password mengarah ke localhost.
6. Jika "Confirm email" aktif, pengguna baru harus mengonfirmasi email sebelum masuk.

## Menjalankan lokal
```
python3 -m http.server 8080    # atau: npx serve
```
Buka http://localhost:8080. Sebelum `js/config.js` diisi, aplikasi menampilkan layar petunjuk setup.

## Deploy ke Vercel
Impor folder ini sebagai proyek statis (tanpa build command, output directory = root).

## Tes
```
node tests/logic.test.mjs      # 49 tes logika (Epley, split, progresi, agregasi)
node tests/e2e/smoke.mjs       # 23 langkah end-to-end (Playwright + Supabase tiruan)
```

## Keterbatasan (jujur)
- **Belum diuji terhadap Supabase sungguhan.** Smoke test memakai Supabase tiruan di memori. `schema.sql` sudah dijalankan di Postgres 16 lokal (tabel, seed 44 latihan, 20 policy terbentuk), tetapi perilaku RLS dan Auth sungguhan, serta email konfirmasi/reset, belum dicoba. Uji sendiri setelah mengisi config.
- Chart.js dan supabase-js dimuat dari CDN; di uji otomatis keduanya digantikan stub.
- 1RM hasil Epley hanyalah **estimasi**, makin kurang akurat di atas ±10 repetisi.
- Kolom bobot manual pada latihan program menimpa perhitungan %1RM; urutan: bobot manual → %1RM × 1RM terbaru (dibulatkan) → bobot terakhir → kosong.
- Data demo ditandai `is_demo`, diberi lencana, dan bisa disembunyikan/dihapus di Pengaturan.
- Referensi ilmiah ada di Pengaturan; DOI dicek lewat pencarian web (Epley 1985 tidak punya DOI). Rekomendasi bersifat umum dan bukan nasihat medis.
