# Boonese Gamestore — Backend API

Backend REST API toko digital game key berbasis **NestJS 11 + TypeScript + SQLite**, dilengkapi dengan:
- **Automated API Testing** menggunakan **Jest + Supertest**
- **Load Testing** menggunakan **k6**
- **Observability & Monitoring** menggunakan **Prometheus + Grafana**

### Tech Stack
- **Framework**: NestJS 11 (`@nestjs/core`, `@nestjs/platform-express`) & TypeScript 5.7
- **Database**: SQLite3 (`sqlite3`, file lokal `boonese-gamestore.sqlite`)
- **Metrics**: `prom-client` (`/metrics`)
- **Testing**: Jest 30 & Supertest 7
- **Load & Monitoring**: k6, Prometheus, Grafana OSS

---

## Prasyarat & Instalasi Tools (Windows)

Pastikan tools berikut sudah terpasang di laptop sebelum menjalankan seluruh rangkaian proyek:

1. **Node.js (v18+ / v20+ LTS) & npm**
   Download dari [nodejs.org](https://nodejs.org/).
2. **k6** *(untuk load testing)*
   Install lewat installer resmi di [grafana.com/docs/k6](https://grafana.com/docs/k6/latest/set-up/install-k6/) atau jalankan di PowerShell:
   ```powershell
   winget install k6 --source winget
   ```
3. **Prometheus** *(binary Windows)*
   Download paket `.zip` Windows dari [prometheus.io/download](https://prometheus.io/download/), lalu ekstrak ke folder lokal (misalnya `C:\prometheus\`, berisi `prometheus.exe`).
4. **Grafana OSS** *(installer/zip Windows, disarankan v13+)*
   Download dari [grafana.com/grafana/download?platform=windows](https://grafana.com/grafana/download?platform=windows), lalu install atau ekstrak paketnya.

> **Catatan:** Setelah menginstall `k6` lewat `winget` atau installer, tutup dan buka ulang terminal/VS Code agar perintah `k6` terbaca di `PATH`.

---

## Quick Start (Menjalankan Aplikasi)

1. Masuk ke folder proyek `boonese-gamestore`.
2. Install semua dependency:
   ```powershell
   npm install
   ```
3. Jalankan server dalam mode development (watch mode):
   ```powershell
   npm run start:dev
   ```
   *(Atau `npm run start` untuk mode standar tanpa watch.)*
4. Server aktif di **`http://localhost:3030`** (port default `3030`, dapat diubah lewat environment variable `PORT`).
   Saat pertama kali menyala, sistem otomatis membuat file `boonese-gamestore.sqlite`, skema tabel, dan mengisi data awal (seed).
5. Verifikasi cepat lewat browser atau curl:
   - Buka `http://localhost:3030/games` → muncul daftar 10 game awal.
   - Buka `http://localhost:3030/metrics` → muncul metrik teks untuk Prometheus.

Untuk build dan menjalankan versi production:
```powershell
npm run build
npm run start:prod
```

---

## Struktur Proyek

```text
boonese-gamestore/
├── src/
│   ├── main.ts                        # Entry point aplikasi (default port 3030)
│   ├── app.module.ts                  # Root module NestJS
│   ├── app.controller.ts              # Endpoint health check (GET /)
│   ├── database/
│   │   └── sqlite.service.ts          # Koneksi SQLite, pembuatan tabel, & auto-seeding
│   ├── users/                         # Manajemen user & validasi role ADMIN
│   ├── games/                         # CRUD katalog game & hitung availableStock
│   ├── game-key/                      # Tambah & kelola stok key (AVAILABLE / SOLD)
│   ├── transactions/
│   │   ├── transactions.service.ts    # Pembelian game atomik & riwayat transaksi
│   │   └── transaction.spec.ts        # Automated API test (Jest + Supertest)
│   └── metrics/                       # Ekspos metrik Prometheus di /metrics (prom-client)
├── test-load.js                       # Skrip load test k6
├── prometheus.yml                     # Konfigurasi scrape Prometheus ke localhost:3030/metrics
├── boonese-gaming-dashboard.json      # Template dashboard Grafana siap import
└── boonese-gamestore.sqlite           # File database SQLite lokal (otomatis dibuat)
```

---

## Data Awal (Seed) & Role

Saat aplikasi dijalankan pertama kali dan tabel masih kosong, `SqliteService` otomatis mengisi data berikut:

### 1. Users
| ID | Username | Email | Role |
|---:|---|---|---|
| `1` | `admin` | `admin@boonese.com` | `ADMIN` |
| `2` | `user1` | `user1@boonese.com` | `USER` |
| `3` | `user2` | `user2@boonese.com` | `USER` |

### 2. Games & Game Keys
- **10 game awal** (ID `1` s.d. `10`, mulai dari *Grand Theft Auto VI* hingga *Red Dead Redemption 2*).
- Setiap game otomatis memiliki **3 game key** berstatus `AVAILABLE` dengan format `UUUUU-WWWWW-XXXXX-YYYYY-ZZZZZ`.

### Aturan Akses
Endpoint khusus admin (`POST /games`, `PUT /games/:id`, `DELETE /games/:id`, dan `POST /game-key`) mewajibkan `requestUserId` milik user dengan role `ADMIN` (yaitu `1`). Jika ID tidak valid atau bukan admin, server mengembalikan **`403 Forbidden`**.

---

## Daftar Endpoint API

Base URL: **`http://localhost:3030`**

| Method | Endpoint | Akses | Deskripsi |
|---|---|---|---|
| `GET` | `/` | Publik | Health check dasar (`Hello World!`) |
| `GET` | `/games` | Publik | Ambil semua game beserta jumlah `availableStock` |
| `GET` | `/games/:id` | Publik | Ambil detail 1 game berdasarkan ID |
| `POST` | `/games` | Admin | Tambah game baru ke katalog |
| `PUT` | `/games/:id` | Admin | Ubah data game (`name`, `description`, `price`) |
| `DELETE` | `/games/:id` | Admin | Hapus game (kirim `requestUserId` di body atau query `?requestUserId=1`; ditolak `400` jika sudah punya transaksi atau key `SOLD`) |
| `POST` | `/game-key` | Admin | Tambah stok key baru ke game (`keyCode` harus unik) |
| `GET` | `/users/:id` | Publik | Ambil detail user berdasarkan ID |
| `POST` | `/transactions/purchase` | Publik | Beli game secara atomik (ubah 1 key `AVAILABLE` → `SOLD`) |
| `GET` | `/transactions/user/:userId` | Publik | Ambil riwayat transaksi milik user |
| `GET` | `/metrics` | Publik | Ekspos metrik Node.js dalam format Prometheus |

### Contoh Payload JSON Penting

**1. Tambah Game (`POST /games`)**
```json
{
  "requestUserId": 1,
  "name": "Hollow Knight: Silksong",
  "description": "Action-adventure sequel set in a haunted kingdom of silk and song.",
  "price": 249000
}
```

**2. Tambah Game Key (`POST /game-key`)**
```json
{
  "requestUserId": 1,
  "gameId": 1,
  "keyCode": "GTA06-KEY04-AAAAA-BBBBB-C0004"
}
```

**3. Beli Game (`POST /transactions/purchase`)**
```json
{
  "userId": 2,
  "gameId": 1
}
```
Contoh response sukses (`201 Created`):
```json
{
  "transactionId": 1,
  "game": "Grand Theft Auto VI",
  "key": "GTA06-KEY01-AAAAA-BBBBB-C0001"
}
```

---

## Automated API Testing (Jest & Supertest)

Jalankan unit/API test dengan perintah:
```powershell
npm test
```
Untuk melihat laporan test coverage:
```powershell
npm run test:cov
```

Test berada di `src/transactions/transaction.spec.ts` dan mencakup 3 skenario utama:
1. Mengembalikan **`404 Not Found`** saat meminta atau membeli game yang tidak ada (`/games/99999` dan `POST /transactions/purchase`).
2. Pembelian game berhasil (**`201 Created`**) dan status key di database berubah dari `AVAILABLE` menjadi **`SOLD`**.
3. Mengembalikan **`400 Bad Request`** dan tidak membuat record transaksi baru saat stok key habis.

> **Catatan:** Data sementara yang dibuat selama pengujian otomatis dihapus kembali di blok `finally`, sehingga test aman dijalankan berulang kali.

---

## Load Testing (k6)

Pastikan server NestJS sudah berjalan di `http://localhost:3030`, lalu jalankan:
```powershell
k6 run test-load.js
```

Konfigurasi pada `test-load.js`:
- **Target**: `GET http://localhost:3030/games` dengan jeda `0.5s` per iterasi.
- **Stages (total 60 detik)**:
  - `15s`: ramp-up dari `0` → `50` Virtual Users (VU)
  - `30s`: tahan di `50` VU
  - `15s`: ramp-down dari `50` → `0` VU
- **Threshold kelulusan**:
  - `http_req_duration`: `p(95) < 250ms`
  - `http_req_failed`: error rate `< 2%` (`rate < 0.02`)

---

## Monitoring (Prometheus & Grafana di Windows)

Jalankan ketiga komponen ini di terminal/aplikasi terpisah:

### 1. Jalankan Backend NestJS
```powershell
npm run start:dev
```
Pastikan `http://localhost:3030/metrics` dapat diakses dan menampilkan data metrik.

### 2. Jalankan Prometheus
Dari folder proyek `boonese-gamestore`, jalankan binary `prometheus.exe` sambil menunjuk file `prometheus.yml` (atau arahkan `--config.file` ke path lengkap `prometheus.yml`):
```powershell
C:\prometheus\prometheus.exe --config.file=prometheus.yml
```
*(Sesuaikan `C:\prometheus\prometheus.exe` dengan lokasi ekstrak Prometheus di laptop masing-masing, atau cukup `prometheus.exe --config.file="D:\SMQA LAB UAS\boonese-gamestore\prometheus.yml"` jika sudah ada di `PATH`.)*

Buka **`http://localhost:9090/targets`** dan pastikan job `boonese-gamestore` (`localhost:3030/metrics`) berstatus **UP** (interval scrape setiap `5s`).

### 3. Jalankan Grafana & Import Dashboard
1. Jalankan service atau binary Grafana (`grafana.exe server` untuk Grafana v13+, atau `grafana-server.exe` untuk versi lama), lalu buka **`http://localhost:3000`** (login default: `admin` / `admin`).
2. Tambahkan data source Prometheus:
   - Buka **Connections → Data sources → Add data source → Prometheus**.
   - Isi **Prometheus server URL** dengan `http://localhost:9090`.
   - Klik **Save & test** hingga muncul status sukses.
3. Import dashboard:
   - Buka **Dashboards → New → Import**.
   - Upload file **`boonese-gaming-dashboard.json`** dari root repository ini, lalu pilih data source Prometheus yang baru dibuat jika diminta.
4. Dashboard **Boonese Gaming Dashboard** akan menampilkan 3 panel:
   - **Memory Usage**: penggunaan resident memory dalam MB (threshold merah di `80 MB`).
   - **Process Uptime**: lama proses Node.js berjalan.
   - **System CPU Usage**: persentase pemakaian CPU (`rate` 30 detik).

### 4. Simulasi Beban Real-Time
Biarkan dashboard Grafana terbuka (atur auto-refresh ke **`5s`**), lalu jalankan `k6 run test-load.js` di terminal lain untuk melihat lonjakan CPU dan Memory secara langsung.

---

## Hasil Pengujian & Verifikasi

Ringkasan hasil verifikasi akhir seluruh komponen proyek:

### 1. Jest Automated Testing (`npm test`)
- **Status:** **PASS** — `1 passed, 1 total` suite (`src/transactions/transaction.spec.ts`), **`3 passed, 3 total`** skenario (terverifikasi 2x eksekusi berturut-turut, state database tetap bersih: `3` users, `10` games, `30` available keys, `0` transaksi sisa):
  - `should return 404 when requesting a game that does not exist` (`GET /games/99999` & `POST /transactions/purchase` → `404`)
  - `should successfully purchase a game and mark the key as SOLD` (`POST /transactions/purchase` → `201`, activation `key` dikembalikan, status key di DB menjadi `SOLD`)
  - `should return 400 and create no transaction when game is out of stock` (`POST /transactions/purchase` → `400`, jumlah record di `transactions` tidak bertambah)

### 2. k6 Load Testing (`k6 run test-load.js`)
- **Status:** **PASS** (exit code `0`, seluruh threshold terpenuhi)
- **Konfigurasi:** `15s` ramp-up (`0 → 50` VU), `30s` steady (`50` VU), `15s` ramp-down (`50 → 0` VU) ke `GET http://localhost:3030/games` (`sleep(0.5)`).

| Metrik | Hasil Aktual | Threshold / Target | Status |
|---|---|---|---|
| `checks_succeeded` (`status is 200`) | `100.00%` (`4.525 / 4.525`) | `100%` | PASS |
| `http_reqs` | `4.525` (`75,16 req/s`) | — | — |
| `http_req_duration` (`p(95)`) | `2.57ms` *(avg `1.02ms`, med `800.5µs`, max `7.22ms`)* | `p(95) < 250ms` | PASS |
| `http_req_failed` | `0.00%` (`0 / 4.525`) | `rate < 2%` | PASS |

### 3. Prometheus Telemetry (`src/metrics/` & `prometheus.yml`)
- **Build (`npm run build`):** Lulus tanpa error.
- **Endpoint `/metrics`:** Aktif di `http://localhost:3030/metrics` dan mengekspos metrik Node.js via `prom-client` (`process_resident_memory_bytes`, `process_start_time_seconds`, `process_cpu_seconds_total`, dll.).
- **Prometheus Target Health (`http://localhost:9090/targets`):** Job `boonese-gamestore` (`http://localhost:3030/metrics`) berstatus **`UP` (`1/1 up`)** dengan `scrape_interval: 5s`.

### 4. Grafana Dashboard (`boonese-gaming-dashboard.json`)
- **Status:** Valid JSON ekspor **Grafana OSS v13.0.2** (`dashboard.grafana.app/v2`) dengan portable datasource label (`prometheus-1`).
- **Panel terverifikasi live:**
  - **Memory Usage** — `Gauge`, unit `MB` (`decmbytes`), query `process_resident_memory_bytes / 1000 / 1000`
  - **Process Uptime** — `Stat`, unit `Duration (s)` (`dtdurations`), query `time() - process_start_time_seconds`
  - **System CPU Usage** — `Time series`, unit `%` (`percent`), query `rate(process_cpu_seconds_total[30s]) * 100`

---

## Troubleshooting Singkat

- **Reset database ke kondisi awal (stok penuh):**
  Hentikan server, hapus file `boonese-gamestore.sqlite`, lalu jalankan `npm run start:dev` lagi. Tabel dan seluruh data seed akan dibuat ulang otomatis.
- **Target Prometheus berstatus `DOWN`:**
  Pastikan server NestJS aktif di port `3030` dan `http://localhost:3030/metrics` bisa dibuka di browser.
- **Port `3030`, `9090`, atau `3000` sudah terpakai:**
  Tutup aplikasi lain yang memakai port tersebut, atau jalankan backend di port lain lewat PowerShell:
  ```powershell
  $env:PORT=3031; npm run start:dev
  ```
  *(Jangan lupa sesuaikan target port di `prometheus.yml` dan `test-load.js` jika port backend diubah.)*
- **Error `403 Forbidden` saat akses endpoint admin:**
  Pastikan payload menyertakan `"requestUserId": 1` (user `ADMIN`).
- **Gagal import `boonese-gaming-dashboard.json` di Grafana:**
  Template dashboard ini diekspor menggunakan format schema v2 (`Grafana v13.0.2`). Pastikan memakai Grafana versi terbaru (v12+/v13+) dan data source Prometheus sudah ditambahkan terlebih dahulu.
- **Perintah `k6` tidak dikenali di terminal:**
  Tutup dan buka kembali PowerShell atau terminal VS Code setelah proses instalasi k6 selesai.
