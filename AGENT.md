# AGENT.md — Panduan Rekayasa & Konvensi untuk Coding Agent

Dokumen ini menjadi panduan teknis bagi developer dan AI coding agent yang memelihara, memperbaiki bug, atau menambahkan fitur baru pada proyek **Playgame**.

---

## 1. Ringkasan Arsitektur

**Playgame** adalah aplikasi *full-stack* React + TypeScript + Express + WebSocket (`ws`) yang berjalan pada satu proses Node.js (`server.ts`, port `3000`):

- **Mode Dev**: `npm run dev` menjalankan `tsx server.ts` yang memasang `vite.middlewares` langsung ke Express (jangan pernah memasang Express di dalam `vite.config.ts`).
- **Mode Produksi**: `npm run build` mengompilasi frontend ke `dist/` dan menyalin `src/assets/` ke `dist/src/assets/` via plugin `copy-unbundled-src-assets` di `vite.config.ts`. `npm start` menjalankan `node server.ts` dengan `NODE_ENV=production`.
- **Dua Jalur Gameplay**:
  1. **4 Game Arcade Real-Time (`flappy`, `hopper`, `sprint`, `stars`)**:
     - Logika simulasi murni & deterministik berada di `src/game/rules.ts` (`WORLD_WIDTH = 960`, `WORLD_HEIGHT = 540`).
     - Mode Solo menjalankan `stepSimulation()` langsung di browser; mode Multiplayer menjalankan `stepSimulation()` secara otoritatif di `server.ts` lalu menyiarkan `game:state` + `game:event` via WebSocket `/ws`.
     - Rendering ditangani oleh `src/game/renderer.ts` di dalam kanvas 60fps terisolasi pada `src/components/GameArena.tsx`.
  2. **Game Papan Berbasis Giliran (`snakes` — Ular Tangga Truth or Dare)**:
     - Logika murni berada di `src/game/snakes.ts` (grid serpentin 7×7 = 49 petak, 1–8 pemain).
     - Mode Lokal (Solo + Bot atau 1–8 *Pass & Play*) dikelola di state lokal `src/components/SnakesBoardGame.tsx`; mode Multiplayer dikelola otoritatif di `room.snakesBoard` pada `server.ts` dan disiarkan via `snakes:state`.

---

## 2. Peta Modul & Tanggung Jawab

| File | Tanggung Jawab |
| :--- | :--- |
| `server.ts` | Server HTTP Express, WebSocket `/ws`, manajemen siklus ruang lobi (1–8 pemain), loop tick multiplayer, & logika host/disconnect. |
| `src/shared/protocol.ts` | Sumber kebenaran tunggal (*single source of truth*) untuk `GameId`, `GAME_CATALOG`, `PLAYER_COLORS`, `ClientMessage`, `ServerMessage`, dan semua tipe snapshot. |
| `src/game/rules.ts` | Fisika, kolisi, *spawning*, skor, parser kode QR (`parseRoomCodeFromInput`), generator kode ruang, & penghitung klasemen Party Cup. **Harus murni tanpa ketergantungan DOM/React.** |
| `src/game/snakes.ts` | Konfigurasi 49 petak, koordinat serpentin (`tileToGridCoord`, `tileToSvgPoint`), 5 tangga, 5 ular, 40 kartu Truth/Dare, & transisi giliran. **Harus murni tanpa ketergantungan DOM/React.** |
| `src/game/renderer.ts` | Seluruh fungsi gambar Canvas 2D (`drawTitleBackdrop`, `drawGameWorld`, karakter, rintangan, meteran ritme, & petunjuk tepi layar mobile). |
| `src/game/particles.ts` | Sistem pool partikel bebas alokasi berlebih untuk efek kepak, bintang, tabrakan, dan cincin. |
| `src/game/audio.ts` | Singleton `arcadeAudio` berbasis Web Audio API (`playFlap`, `playScore`, `playBoost`, `playDash`, `playHit`, `playOverheat`, `playDiceRoll`, `playLadderClimb`, `playSnakeSlide`, `playCardFlip`, `playCountdown`, `playVictory`). |
| `src/network/useLobbySocket.ts` | Hook WebSocket klien dengan *auto-reconnect*, *latest-snapshot ref* (`worldRef`) agar tidak memicu re-render React 60Hz, serta state `room` dan `snakesBoard`. |
| `src/components/HomeHub.tsx` | Layar beranda **Playgame** dengan sorotan game terpilih, daftar langsung 5 pilihan game, pemilih kecepatan, tombol Scan QR, dan dok jempol mobile. |
| `src/components/GameArena.tsx` | Loop `requestAnimationFrame` tunggal (`useEffect(..., [worldRef])`), sistem kamera potret mobile, kontrol sentuh (rocker, joystick analog 360°, tombol jempol), HUD rendah-oklusi, dan modal jeda/hasil. |
| `src/components/SnakesBoardGame.tsx` | Tampilan papan 7×7, bingkai ilustrasi, lapisan SVG tangga & ular, pion terklaster untuk 1–8 pemain, dadu SVG, modal kartu Truth/Dare, panduan petak, & pengaturan roster lokal 1–8 pemain. |
| `src/components/LobbyView.tsx` | Hub Buat/Gabung Ruang, generator QR (`qrcode`), daftar slot 1–8 pemain, pengaturan ruang oleh Host, & pemilihan warna karakter. |
| `src/components/QrScannerModal.tsx` | Pemindai QR (`jsqr`) via `getUserMedia`, unggah gambar galeri, dan input kode manual. |
| `src/App.tsx` | Orkestrator layar (`title`, `lobby`, `playing`, `paused`, `gameover`), pemilih 5 game, deep-link query params (`?room=`, `?game=`, `?autostart=1`), dan pintasan keyboard global. |

---

## 3. Aturan Kritis & Batasan Rekayasa (WAJIB DIPATUHI)

### A. Keamanan Runtime Server (`tsx` / Node.js)
1. **Jangan pernah mengimpor file aset gambar (`.jpg`, `.png`, `.svg`) di `server.ts` atau modul yang diimpor oleh `server.ts`** (seperti `src/shared/protocol.ts`, `src/game/rules.ts`, atau `src/game/snakes.ts`). Node/`tsx` akan gagal memuat modul biner gambar. Gunakan selalu string URL root-relative (contoh: `'/src/assets/images/...'`) yang tetap valid di dev maupun build produksi berkat plugin `copy-unbundled-src-assets` di `vite.config.ts`.
2. **Validasi semua input WebSocket di sisi server**: Pertahankan pembatasan nilai (`clamp`) untuk `moveX`/`moveY` (`[-1, 1]`), panjang nama, `maxPlayers` (`1..8`), `gameId`, dan hak akses `actor.isHost`.
3. **Aksi Host vs Peserta Non-Host**: Jangan biarkan tombol UI peserta non-host memanggil pesan khusus Host (`room:return_lobby`, `room:start`, `room:next_round`) secara diam-diam. Untuk peserta non-host yang menekan tombol keluar saat pertandingan, arahkan ke `onBackToTitle` (yang memanggil `leaveRoom()`).

### B. Performa Canvas 60Hz & Mobile
4. **Dilarang memanggil React `setState` pada 60Hz di dalam `requestAnimationFrame`**. Simpan input keyboard/sentuh, posisi kamera, dan snapshot jaringan (`worldRef`) di dalam `useRef`. Sinkronkan HUD React maksimal ~10Hz dan hanya jika angka bulat berubah.
5. **Jeda redraw kanvas di balik modal statis**: `GameArena` menerima prop `modalCovered` (`pickerOpen || scannerOpen`) dan memeriksa `screenState` (`lobby`, `paused`, `gameover`). Saat tertutup modal, render kanvas cukup satu kali per perubahan ukuran/state agar baterai HP aman dan *main thread* tetap ringan.
6. **Dimensi Dunia Kanvas adalah `960 × 540` (BUKAN `1280 × 720`)**:
   - `WORLD_WIDTH = 960`, `WORLD_HEIGHT = 540`
   - `FLAPPY_BIRD_X = 210`, `FLAPPY_GROUND_Y = 476`
   - `HOPPER_FLOOR_Y = 456`
   - Selalu hitung kamera potret mobile (`viewW`, `targetCamX`) dan koordinat partikel relatif terhadap konstanta dari `src/game/rules.ts`.
7. **Kompatibilitas Sentuh Mobile**:
   - Gunakan `h-[100dvh]` dan `env(safe-area-inset-bottom)` untuk semua kontainer layar penuh dan modal.
   - Setiap kontrol permainan sentuh wajib memiliki `touch-none select-none`, ukuran target minimal `44×44px`, `setPointerCapture` untuk pad geser/joystick, serta pembersihan state di `onPointerUp`, `onPointerCancel`, `blur`, dan `visibilitychange`.
   - Jangan gunakan `window.alert`, `window.confirm`, atau `window.open` (aplikasi berjalan di dalam iframe maupun browser mobile).

### C. Sistem Desain & Bahasa UI
8. **Bahasa UI**: Seluruh teks yang tampil ke pengguna harus menggunakan **Bahasa Indonesia** yang natural, ringkas, dan jelas.
9. **Bahasa Visual ("Sunlit Skyworld Arcade")**:
   - Palet: langit cerah (`#0EA5E9` → `#7DD3FC`), panel krem hangat (`#FFFBF0`), garis tinta gelap (`#1E293B`), aksen oranye/kuning/zamrud/koral.
   - Tipografi: `Bricolage Grotesque` (`.font-display`), `Plus Jakarta Sans` (body), `JetBrains Mono` (`.font-mono-code`, angka menggunakan `tabular-nums`).
   - Utilitas panel/tombol: gunakan kelas `.arcade-panel`, `.arcade-btn`, `.hud-stroke`, `.hud-stroke-sm` dari `src/index.css`.
   - **Hindari `backdrop-filter`** di atas kanvas permainan live dan hindari dekorasi *pill badge* berlebihan pada metadata statis.
   - Semua tag `<img>` wajib memakai `referrerPolicy="no-referrer"` dan mekanisme fallback (`onError`) agar tidak pernah menampilkan ikon gambar rusak.

---

## 4. Alur Menambahkan Game Baru (Game ke-6)

Jika diminta menambah permainan baru:
1. Tambahkan ID game baru pada union `GameId` dan entri lengkapnya di `GAME_CATALOG` pada `src/shared/protocol.ts` (termasuk `coverImage`, `controlsDesktop`, dan `controlsMobile`).
2. Tambahkan sanitasi ID game pada `sanitizeGameId()` di `server.ts` dan parser query `?game=` di `src/App.tsx`.
3. Implementasikan aturan murni + *unit test*:
   - Untuk game aksi *real-time*: tambahkan inisialisasi & fungsi `step*` di `src/game/rules.ts`, render di `src/game/renderer.ts`, framing kamera potret + kontrol sentuh di `src/components/GameArena.tsx`, dan test di `src/game/rules.test.ts`.
   - Untuk game papan/giliran: buat modul murni baru di `src/game/<nama>.ts` + `<nama>.test.ts`, komponen UI di `src/components/`, dan routing di `server.ts` + `src/network/useLobbySocket.ts` + `src/App.tsx`.
4. Tambahkan ikon SVG di `GameEmblemIcon` (`src/components/TitleEmblem.tsx`) dan pastikan semua gambar sampul terpasang rapi.

---

## 5. Daftar Perintah Verifikasi Wajib

Setiap selesai melakukan perubahan kode, jalankan gerbang verifikasi berikut sebelum menyelesaikan tugas:

```bash
# 1. Unit test logika murni (wajib 100% lulus)
npx --yes tsx --test src/game/rules.test.ts src/game/snakes.test.ts

# 2. Pemeriksaan tipe TypeScript
npm run lint

# 3. Kompilasi build produksi Vite
npm run build
```

### Verifikasi Browser & Mobile (Jika Mengubah UI/Kanvas)
- **HMR dinonaktifkan** (`DISABLE_HMR=true` pada lingkungan preview): selalu restart dev server setelah mengubah kode sebelum memeriksa `http://localhost:3000`.
- Gunakan *deep links* untuk menguji tiap game secara deterministik:
  - `http://localhost:3000/?game=flappy&autostart=1`
  - `http://localhost:3000/?game=snakes&autostart=1`
  - `http://localhost:3000/?game=hopper&autostart=1`
  - `http://localhost:3000/?game=sprint&autostart=1`
  - `http://localhost:3000/?game=stars&autostart=1`
- Periksa viewport **mobile (`390×844`)** dan **desktop (`1440×900`)**: pastikan `document.documentElement.scrollWidth <= window.innerWidth`, 0 galat konsol, seluruh gambar memiliki `naturalWidth > 0`, dan kontrol sentuh tidak tumpang tindih dengan area main.
