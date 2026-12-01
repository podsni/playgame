# Playgame — Arena Game Pesta Daring 1–8 Pemain

**Playgame** adalah aplikasi web game pesta (*party arcade*) berbahasa Indonesia yang dirancang **mobile-first** sekaligus responsif penuh untuk desktop. Sebanyak **1 hingga 8 pemain** dapat bermain santai sendiri, bergantian di satu ponsel (*Pass & Play*), atau bertanding bersama lintas ponsel secara *real-time* melalui **Ruang Lobi Kustom**, **kode ruang 6 karakter**, dan **Scan QR**.

---

## Daftar Isi

- [Sorotan Fitur](#sorotan-fitur)
- [Katalog 5 Permainan & Cara Main](#katalog-5-permainan--cara-main)
- [Ruang Lobi Kustom & Scan QR (1–8 Pemain)](#ruang-lobi-kustom--scan-qr-18-pemain)
- [Sistem Skor & Klasemen Party Cup](#sistem-skor--klasemen-party-cup)
- [Pengalaman Mobile-First](#pengalaman-mobile-first)
- [Arsitektur & Tech Stack](#arsitektur--tech-stack)
- [Struktur Proyek](#struktur-proyek)
- [Referensi HTTP API & WebSocket (`/ws`)](#referensi-http-api--websocket-ws)
- [Parameter URL Cepat (Deep Links)](#parameter-url-cepat-deep-links)
- [Instalasi, Pengembangan & Pengujian](#instalasi-pengembangan--pengujian)
- [Pemecahan Masalah (Troubleshooting)](#pemecahan-masalah-troubleshooting)

---

## Sorotan Fitur

- **5 Game Pesta Lengkap dalam Satu Aplikasi**: Mulai dari aksi refleks cepat (**Flappy Lomba**, **Lompat Awan**, **Tarik Kilat**, **Tangkap Bintang**) hingga game papan sosial 49 petak (**Ular Tangga Truth or Dare**).
- **1 hingga 8 Pemain (Solo, Lokal Pass & Play, dan Daring Lintas HP)**: Setiap pemain dapat memilih nama bebas dan salah satu dari **8 warna karakter khas** (*Jingga Senja, Biru Samudra, Hijau Zamrud, Merah Koral, Kuning Mentari, Ungu Anggrek, Toska Karang, Pink Sakura*).
- **Ruang Lobi Kustom + Kode QR Instan**: Host membuat ruang, mengatur jenis game, batas pemain (`1–8`), kecepatan (`Santai` / `Standar` / `Cepat`), serta jumlah ronde (`1` / `3` / `5`), lalu membagikan **QR Code** atau kode 6 karakter.
- **Pemindai QR 3-Jalur**: Mendukung kamera belakang langsung (*live camera viewfinder*), unggah foto/screenshot QR dari galeri HP, maupun ketik kode/tautan manual.
- **Simulasi Server-Otoritatif**: Seluruh pergerakan multiplayer dan giliran papan diproses oleh server agar sinkron di semua layar. Hosting Node.js menggunakan WebSocket. ChatGPT Sites menggunakan Cloudflare Workers dan D1.
- **Audio Arcade Prosedural**: Seluruh efek suara (kepak sayap, skor, boost, dash, lempar dadu, naik tangga, meluncur ular, kartu terbuka, hitungan mundur, dan kemenangan) dihasilkan langsung lewat **Web Audio API** tanpa file audio eksternal, lengkap dengan tombol bisukan (`M`).

---

## Katalog 5 Permainan & Cara Main

| No | Permainan | Kode ID | Gaya Main | Durasi / Target | Kontrol Mobile | Kontrol Desktop |
| :-: | :--- | :---: | :--- | :--- | :--- | :--- |
| 1 | **Flappy Lomba** | `flappy` | Terbang & refleks | Bertahan hidup | Ketuk layar / tombol `KEPAK!` | `Spasi`, `W`, `↑`, atau klik |
| 2 | **Ular Tangga ToD** | `snakes` | Papan sosial 7×7 | Capai Petak `49` | Tombol `Kocok Dadu` & kartu ToD | Klik / `Spasi` |
| 3 | **Lompat Awan** | `hopper` | Hindar rintangan | Bertahan hidup | Pad geser kiri-kanan + `LOMPAT` | `A`/`D` atau `←`/`→` + `Spasi` |
| 4 | **Tarik Kilat** | `sprint` | Balap irama (*timing*) | Garis finis `100m` | Ketuk tombol `PACU!` saat hijau | `Spasi`, `W`, `↑`, atau klik |
| 5 | **Tangkap Bintang** | `stars` | Arena *dash* | `45 detik` | **Joystick analog 360°** + `DASH` | `WASD` / `Panah` + `Spasi` |

### 1. Flappy Lomba (`flappy`)
Terbang melewati celah pipa langit bersama hingga 8 burung sekaligus.
- **Skor**: `+1` untuk setiap pipa yang berhasil dilewati, dan `+2` bonus saat mengambil **cincin emas** di tengah celah pipa.
- **Perlindungan Awal Ronde**: Di awal pertandingan terdapat fase *grace hover* 2,6 detik lengkap dengan petunjuk `▲ KETUK TERBANG!` sehingga pemain dapat mengatur ritme sebelum gravitasi penuh aktif.
- **Tantangan Dinamis**: Semakin jauh melaju, celah pipa mulai bergerak naik-turun secara bertahap.

### 2. Ular Tangga Truth or Dare (`snakes`)
Permainan papan serpentin **7×7 (Petak 1 s.d. 49)** berlatar ilustrasi kepulauan yang mendukung **1–8 pemain**, baik **Solo + Bot**, **Lokal Pass & Play di 1 HP** (campuran pemain manusia & bot), maupun **Daring lintas HP**.
- **5 Tangga Emas (`NAIK`)**: `3 → 16`, `9 → 23`, `18 → 32`, `27 → 41`, `34 → 45`.
- **5 Ular Jahil (`LICIN`)**: `14 → 5`, `24 → 12`, `31 → 19`, `40 → 26`, `47 → 33`.
- **Petak Spesial**:
  - **7 Petak `TRUTH`** (`4, 11, 20, 29, 36, 42, 46`): Membuka salah satu dari **20 kartu pertanyaan jujur** berbahasa Indonesia. Selesai = `+1` petak; Lewati = `-2` petak.
  - **7 Petak `DARE`** (`6, 15, 22, 30, 38, 44, 48`): Membuka salah satu dari **20 kartu tantangan seru**. Selesai = `+2` petak; Lewati = `-2` petak.
  - **4 Petak `T / D`** (`8, 17, 28, 39`): Pemain bebas memilih kartu **Truth** atau **Dare**.
  - **3 Petak `+DADU`** (`10, 25, 37`): Langsung mendapat giliran lempar dadu tambahan.
  - **3 Petak `ANGIN +3`** (`7, 21, 35`): Terdorong maju otomatis `3` petak.
  - **2 Petak `TUKAR`** (`13, 33`): Bertukar posisi dengan pemain terdepan (atau maju `+2` petak jika bermain solo).
- **Aturan Tambahan**: Angka dadu **6** pada pendaratan normal memberi lemparan bonus. Langkah yang melebihi petak `49` akan memantul mundur. Pemenang adalah pemain pertama yang tepat mendarat di **Petak 49**.

### 3. Lompat Awan (`hopper`)
Bertahan di atas jembatan awan sambil mengumpulkan bintang bonus dan menghindari tiga jenis rintangan dengan tanda peringatan visual:
- **Meteor Jatuh**: Muncul sorotan peringatan merah dan lingkaran target di lantai sebelum jatuh.
- **Bilah Angin (*Sawblade*)**: Menyapu rendah dari sisi kiri atau kanan, dilengkapi indikator peringatan `>>` / `<<` yang menempel di tepi layar ponsel.
- **Bola Magma**: Melompat memantul melintasi jembatan awan.

### 4. Tarik Kilat (`sprint`)
Adu cepat pesawat layang menempuh lintasan **100 meter** dengan mekanik meteran irama di bagian atas arena:
- **Zona Hijau (`TURBO 2X`)**: Akselerasi puncak + efek percikan turbo.
- **Zona Kuning**: Dorongan kecepatan standar.
- **Zona Merah (`PANAS!`)**: Mesin mengalami *overheat* sejenak sehingga kecepatan melambat.

### 5. Tangkap Bintang (`stars`)
Arena berdurasi **45 detik** untuk berebut **bintang biasa (`+1`)** dan **komet super (`+3`)** sambil menghindar dari 3 jenis drone penjaga:
- **Chaser (Merah)**: Mengejar pemain terdekat secara aktif.
- **Orbiter (Kuning)**: Berpatroli mengikuti jalur melingkar angka delapan.
- **Charger (Ungu)**: Mengunci arah target dengan garis putus-putus sebelum melesat cepat.
- **Navigasi Mobile**: Dilengkapi **joystick analog 360°**, tombol **DASH**, serta panah penunjuk arah di tepi layar jika ada bintang yang berada di luar pandangan kamera.

---

## Ruang Lobi Kustom & Scan QR (1–8 Pemain)

### Alur Bermain Bersama Lintas HP
1. **Host** membuka menu **Ruang Lobi** → tab **Buat Ruang**.
2. Isi nama pemain, pilih warna karakter, nama ruang, game awal, batas pemain (`1–8`), kecepatan (`Santai` / `Standar` / `Cepat`), dan jumlah ronde (`1` / `3` / `5`), lalu tekan **Buat Ruang**.
3. Ruang langsung menghasilkan **Kode Ruang 6 karakter** (tanpa huruf/angka ambigu seperti `0/O/1/I`) dan **QR Code Undangan**.
4. **Teman (hingga 7 pemain lain)** membuka aplikasi di HP masing-masing lalu memilih salah satu cara bergabung:
   - Tekan **Scan QR** dan arahkan kamera ke QR di layar Host.
   - Unggah screenshot/foto QR dari galeri lewat tombol **Pilih Foto QR** (berguna jika izin kamera tidak tersedia).
   - Ketik langsung kode ruang 6 karakter atau tempel tautan undangan (`/?room=XXXXXX`).
5. Semua pemain menekan **Siap Main**, lalu Host menekan **Mulai Main** untuk memulai hitungan mundur serentak.

### Kontrol & Ketahanan Ruang
- **Migrasi Host Otomatis**: Jika Host meninggalkan ruang, hak Host otomatis berpindah ke pemain berikutnya yang masih terhubung.
- **Manajemen Pemain**: Host dapat mengeluarkan pemain (*kick*) dari ruang tunggu dan mengganti game atau pengaturan di antara pertandingan.
- **Auto-Reconnect**: Hook WebSocket klien otomatis mencoba tersambung ulang jika koneksi seluler terputus sesaat.

---

## Sistem Skor & Klasemen Party Cup

Di mode multiplayer, setiap akhir ronde memberikan **Poin Cup** berdasarkan peringkat pemain pada ronde tersebut. Poin diakumulasikan selama seluruh ronde (`1`, `3`, atau `5` ronde) untuk menentukan juara **Party Cup**:

| Peringkat Ronde | #1 | #2 | #3 | #4 | #5 | #6 | #7 | #8 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Poin Cup** | `+10` | `+7` | `+5` | `+4` | `+3` | `+2` | `+1` | `+1` |

---

## Pengalaman Mobile-First

Seluruh tata letak dan kontrol permainan dioptimalkan khusus untuk layar ponsel potret maupun lanskap:
- **Kamera Potret Cerdas**: Pada 4 game kanvas (`960 × 540`), kamera otomatis melakukan *zoom* mengikuti pemain di layar potret agar karakter, pipa, meteor, meteran `TURBO 2X`, dan arena terlihat besar dan tajam tanpa celah kosong.
- **Kontrol Jempol Ergonomis**: Area sentuh lebar (`touch-none`, bebas seleksi teks tak sengaja, target sentuh minimal `44×44px`) dengan dukungan *pointer capture* agar geseran jempol tetap responsif meski keluar sedikit dari tombol.
- **Viewport & Safe Area Modern**: Memanfaatkan `100dvh` dan `env(safe-area-inset-bottom)` sehingga tombol kontrol bawah tidak tertutup *home indicator* iOS maupun bilah navigasi Android, serta terjamin bebas *horizontal scroll*.
- **Hemat Baterai**: Loop render kanvas otomatis dijeda ketika tertutup modal statis (Pemilih Game, Pemindai QR, Jeda, atau Lobi).

---

## Arsitektur & Tech Stack

```text
+-----------------------------------+        WebSocket (/ws) + REST (/api/*)        +-----------------------------------+
|      Klien Browser / HP (1–8)     | <===========================================> |     Server Node.js (server.ts)    |
|-----------------------------------|                                               |-----------------------------------|
| • React 19 + TypeScript + Vite 8  |   • room:create / join / ready / start        | • Express 4 (HTTP + Static dist/) |
| • Tailwind CSS v4 + Lucide Icons  |   • game:input (flap/jump/pump/dash/move/...) | • ws (WebSocket Server /ws)       |
| • Canvas 2D 60fps (GameArena.tsx) |   • game:state & snakes:state snapshots       | • Simulasi Otoritatif:            |
| • Papan 7x7 SVG (SnakesBoardGame) |   • game:event (audio/partikel instan)        |   - src/game/rules.ts (4 arcade)  |
| • QR Gen (qrcode) & Scan (jsqr)   |   • game:round_summary (Party Cup)            |   - src/game/snakes.ts (ToD 49p)  |
| • Web Audio API (arcadeAudio)     |                                               | • Manajemen Lobi & Host Migration |
+-----------------------------------+                                               +-----------------------------------+
```

### Teknologi Utama

| Kategori | Paket / Teknologi | Kegunaan |
| :--- | :--- | :--- |
| **UI & Framework** | React 19, TypeScript 7, Vite 8, Tailwind CSS v4 | Antarmuka lobi, HUD, pemilih game, dan papan Ular Tangga ToD |
| **Ikon & Animasi** | `lucide-react`, `motion`, HTML5 Canvas 2D | Ikon vektor, transisi antarmuka, dan render 4 game aksi 60fps |
| **Backend & Realtime** | `express`, `ws`, `tsx`, `dotenv` | Server tunggal HTTP + WebSocket otoritatif pada port `3000` |
| **QR Code** | `qrcode`, `jsqr` | Pembuatan QR undangan ruang dan dekoding QR dari kamera/galeri |
| **Audio** | Web Audio API bawaan browser | Sintesis 12 efek suara arcade secara prosedural |
| **Pengujian** | `node:test` + `tsx` | Unit test deterministik untuk simulasi arcade, parser QR, & papan ToD |

---

## Struktur Proyek

```text
.
├── server.ts                         # Entry point Express + WebSocket (/ws) + Vite dev middleware
├── index.html                        # Entry HTML, Google Fonts, & metadata OpenGraph
├── metadata.json                     # Metadata aplikasi & izin kamera untuk Scan QR
├── package.json                      # Skrip npm & daftar dependensi
├── vite.config.ts                    # Konfigurasi Vite + salin otomatis src/assets ke dist/
├── tsconfig.json                     # Konfigurasi TypeScript
├── .env.example                      # Contoh variabel lingkungan
├── README.md                         # Dokumentasi utama proyek
├── AGENT.md                          # Panduan rekayasa & konvensi untuk developer / coding agent
└── src/
    ├── main.tsx                      # Bootstrap React root
    ├── App.tsx                       # Pengelola layar utama, pemilih 5 game, & deep links
    ├── index.css                     # Token warna Skyworld Arcade, tipografi, & aturan sentuh mobile
    ├── assets/images/                # Ilustrasi sampul 5 game & bingkai papan Ular Tangga
    ├── shared/
    │   └── protocol.ts               # Tipe bersama Client/Server WS, katalog 5 game, & 8 warna pemain
    ├── network/
    │   └── useLobbySocket.ts         # Hook WebSocket klien, auto-reconnect, & aksi ruang lobi
    ├── game/
    │   ├── rules.ts                  # Simulasi deterministik 4 game arcade, kode ruang, & klasemen
    │   ├── rules.test.ts             # Unit test logika arcade & parser QR
    │   ├── snakes.ts                 # Mesin Ular Tangga 7×7 Truth or Dare (49 petak, 40 kartu)
    │   ├── snakes.test.ts            # Unit test koordinat papan, tangga/ular, & kartu ToD
    │   ├── renderer.ts               # Renderer Canvas 2D untuk latar & 4 game aksi
    │   ├── particles.ts              # Pool partikel bulu, bintang, percikan, & cincin efek
    │   └── audio.ts                  # Sintesis efek suara Web Audio API
    └── components/
        ├── HomeHub.tsx               # Beranda Playgame dengan sorotan game terpilih & daftar 5 pilihan game
        ├── GameArena.tsx             # Kanvas 60fps, kamera potret mobile, kontrol sentuh, & HUD
        ├── SnakesBoardGame.tsx       # Papan 49 petak, SVG tangga/ular, dadu, kartu ToD, & roster 1–8p
        ├── LobbyView.tsx             # Hub Buat/Gabung Ruang, QR undangan, slot 1–8 pemain, & setelan
        ├── QrScannerModal.tsx        # Pemindai QR kamera langsung + unggah galeri + input manual
        └── TitleEmblem.tsx           # Logo vektor Playgame & ikon vektor 5 game
```

---

## Referensi HTTP API & WebSocket (`/ws`)

### REST Endpoints (`server.ts`)

| Method & Path | Deskripsi | Contoh Respons |
| :--- | :--- | :--- |
| `GET /api/health` | Cek status server & jumlah ruang aktif | `{ "ok": true, "activeRooms": 2 }` |
| `GET /api/rooms/:code` | Cek detail ringkas ruang berdasarkan kode 6 karakter | `{ "exists": true, "code": "SKY492", "roomName": "...", "gameId": "flappy", "playerCount": 3, "maxPlayers": 8, "phase": "waiting" }` |

### Pesan WebSocket (`src/shared/protocol.ts`)

- **Klien → Server (`ClientMessage`)**:
  - Manajemen Ruang: `room:create`, `room:join`, `room:leave`, `room:update_profile`, `room:ready`, `room:update_settings`, `room:kick`, `room:start`, `room:next_round`, `room:return_lobby`.
  - Input Permainan: `game:input` dengan aksi:
    - Arcade: `'flap'`, `'jump'`, `'pump'`, `'dash'`, `'move'` (mendukung vektor analog `moveX`, `moveY` serta tombol `heldLeft`, `heldRight`).
    - Ular Tangga ToD: `'roll'`, `'tod_choose'` (`choice: 'truth' | 'dare'`), `'tod_done'`, `'tod_skip'`.
- **Server → Klien (`ServerMessage`)**:
  - Sesi & Ruang: `connected`, `room:state`, `room:error`, `room:kicked`.
  - Sinkronisasi Game: `game:state` (snapshot dunia 4 game arcade), `snakes:state` (snapshot papan 49 petak), `game:event` (pemicu audio & partikel lokal), dan `game:round_summary` (klasemen akhir ronde & Party Cup).

---

## Parameter URL Cepat (*Deep Links*)

Mendukung query string URL untuk berbagi ruang secara instan atau langsung melompat ke game tertentu:

| Parameter URL | Efek |
| :--- | :--- |
| `/?room=SKY492` | Langsung membuka tab **Gabung Ruang** dengan kode `SKY492` terisi otomatis (digunakan oleh QR Code). |
| `/?autostart=1` | Langsung memulai game aktif dalam mode solo tanpa melewati layar judul. |
| `/?game=snakes&autostart=1` | Langsung membuka game pilihan (`flappy`, `snakes`, `hopper`, `sprint`, atau `stars`) dalam mode langsung main. |

---

## Instalasi, Pengembangan & Pengujian

### Prasyarat
- **Node.js** versi `20` atau lebih baru
- **npm** (atau package manager Node kompatibel)

### 1. Menjalankan Server Pengembangan

```bash
# Pasang seluruh dependensi
npm install

# Jalankan server pengembangan (Express + WebSocket /ws + Vite pada port 3000)
npm run dev
```

Buka `http://localhost:3000` di browser desktop atau ponsel.

### 2. Pengujian & Pemeriksaan Kualitas Kode

```bash
# Pemeriksaan tipe TypeScript
npm run lint

# Jalankan seluruh unit test logika game & papan Ular Tangga (12 test)
npx --yes tsx --test src/game/rules.test.ts src/game/snakes.test.ts
```

### 3. Build & Menjalankan Mode Produksi

```bash
# Bangun bundel produksi ke folder dist/ (termasuk menyalin aset gambar)
npm run build

# Jalankan server produksi pada port 3000
NODE_ENV=production npm start
```

### Variabel Lingkungan
Lihat `.env.example` untuk konfigurasi standar:
- `PORT` *(opsional, default `3000`)* — Port HTTP & WebSocket server.
- `APP_URL` *(opsional)* — Alamat URL publik aplikasi saat dideploy.

---

## Pemecahan Masalah (Troubleshooting)

- **Kamera Scan QR tidak muncul saat dibuka lewat IP Wi-Fi lokal (`http://192.168.x.x:3000`)**:
  Browser mobile mewajibkan koneksi **HTTPS** atau `localhost` untuk mengakses kamera langsung (`getUserMedia`). Saat bermain lewat jaringan LAN HTTP biasa, gunakan tombol **Pilih Foto QR** (unggah screenshot QR) atau ketik langsung **kode 6 karakter**.
- **Suara belum terdengar di iOS / Android**:
  Browser mobile memblokir audio sebelum ada interaksi sentuhan pertama. Ketuk layar atau tombol apa saja sekali, dan pastikan ikon speaker di pojok kanan atas tidak dalam kondisi bisu (`M`).
- **Koneksi ruang terputus saat berpindah aplikasi di HP**:
  Biarkan beberapa detik saat kembali ke tab browser agar WebSocket otomatis tersambung kembali, atau masuk ulang menggunakan kode ruang 6 karakter yang sama.

---

## Dokumentasi Pengembang

Untuk detail arsitektur internal, konvensi kode, aturan keamanan runtime server, panduan menambah game ke-6, dan daftar verifikasi perubahan, lihat [`AGENT.md`](./AGENT.md).

## Deploy di ChatGPT Sites

Jalankan `npm run build:sites` untuk membangun frontend dan Worker multiplayer.
Arsip deploy memuat `dist/client/`, Worker di `dist/server/index.js`, manifest Sites,
dan migrasi D1 dari `drizzle/`. Sites menyiapkan binding `DB` dan menjalankan migrasi
saat publikasi. Untuk mengundang teman, buat ruang lalu bagikan tautan undangan,
kode 6 karakter, atau QR. Kapasitas ruang mencakup Host.

Untuk hosting Node.js, jalankan `npm run build` lalu `npm start`.
