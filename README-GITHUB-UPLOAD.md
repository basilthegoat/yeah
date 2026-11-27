# Cara Upload & Build APK via GitHub (tanpa git, tanpa install apa-apa)

## Langkah 1: Buat akun & repo GitHub
1. Buka https://github.com di HP atau laptop, daftar akun baru (kalau belum ada).
2. Klik tanda `+` di pojok kanan atas → **New repository**.
3. **Repository name:** `omori-android` (atau bebas).
4. Pilih **Public** (free).
5. Jangan centang "Add a README file" (kita upload folder sendiri).
6. Klik **Create repository**.

## Langkah 2: Upload kode ke GitHub via browser
1. Di halaman repo baru, klik link **"uploading an existing file"**.
2. Buka folder ini di file explorer:
   ```
   C:\Users\Acer\.gemini\antigravity\scratch\omori-port\github-upload
   ```
3. Seret semua file & folder (`android`, `nwcompat`, `.github`) ke area upload di browser.
   - Folder `android` → source code Android
   - Folder `nwcompat` → source code JS compat layer (sudah ada fix loader/video/performance)
   - Folder `.github/workflows/build.yml` → instruksi build otomatis
4. Klik **Commit changes**.

## Langkah 3: Mulai build otomatis
1. Di halaman repo, klik tab **Actions** (tengah atas).
2. Klik workflow **"Build OMORI APK"**.
3. Klik tombol **Run workflow** di kanan → pilih branch `main` → klik hijau **Run workflow**.
4. Tunggu sekitar 5-10 menit. Di bawah akan ada warna hijau (berhasil) atau merah (gagal).

## Langkah 4: Download APK
1. Kalau build berhasil (warna hijau), klik nama build yang selesai.
2. Di kanan bawah cari section **"Artifacts"**.
3. Klik `OMORI-debug-apk` → file `.apk` akan terdownload.
4. Pindahkan file `.apk` ke HP Poco F5 (via USB / kabel / Bluetooth / Telegram).
5. Di HP: **Pengaturan → Keamanan → Install unknown apps** → izinkan browser/file manager kamu.
6. Buka file `.apk` → **Install**.

## Catatan
- Build ini **Debug APK** (bisa diinstall coba-coba, tidak perlu keystore/signing).
- Jika build gagal, lihat log di tab **Actions** (merah), lalu screenshot dan kirim ke aku.
- Kalau ingin mengubah kode lagi nanti, tinggal edit di folder `github-upload`, upload ulang, lalu klik **Run workflow** lagi.
