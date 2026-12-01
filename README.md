# Bike Life City — 3D Open-World BMX & Daily Life Simulator

Game simulasi bersepeda *open-world* 3D berbasis browser dengan perspektif orang ketiga dan orang pertama. Terinspirasi kebebasan eksplorasi kota bergaya GTA, game ini berfokus pada rutinitas harian, lalu lintas kota, ekonomi lokal, dan atraksi sepeda BMX di Skate Park.

## Fitur Utama (Milestone M1 – M9)
- **Eksplorasi Kota 3D (`600 x 600 m`):** Zona Perumahan, Pusat Kota, Taman Kota, dan Skate Park dengan siklus siang-malam dinamis serta lampu jalan otomatis.
- **Fisika Sepeda & Kustomisasi:** Akselerasi kayuhan, momentum tanjakan/turunan, kemiringan belok (*lean*), rem, *bunny hop*, kamera 1st/3rd person (`V`), cat rangka sepeda, dan *upgrade* kayuhan hingga Level 3 di **Bike Shop**.
- **Rutinitas Harian & Interior Rumah:** Masuk rumah (`E`) untuk makan/minum di kulkas, tidur di kasur (fast-forward ke 06:00), dan ganti pakaian di **Lemari Pakaian** (5 variasi outfit).
- **Skate Park & Kombo Trik:** *Quarter pipe*, *half pipe*, *fun box*, *kicker ramp*, *bowl*, *rail grind* (`X`), *wheelie manual* (`C`), kombo trik udara, *slow-motion* sinematik pada trik besar (>= 1.500 poin), dan *high score* lokal.
- **Populasi NPC & Lalu Lintas Kota:** Warga dengan rutinitas harian, antrean tertib di Warung, dialog (`E`), pertarungan kombo 3-hit (`F` / Klik Kiri), serta lalu lintas mobil dua arah yang mengerem otomatis dengan klakson.
- **Ekonomi (`Rp`), Toko & Misi Kurir:** Saldo awal `Rp 50.000`, transaksi di **Bike Shop**, **Minimarket**, dan **Warung**, bonus uang dari trik bersih, serta misi kurir berbatas waktu dari **Pos Kurir** (`J`).
- **Cuaca Hujan & Sistem Wanted:** Pergantian cuaca **Cerah** dan **Hujan** (`U`) dengan efek jalan basah, serta sistem buronan polisi (**Wanted ★1–3**) dengan pengejaran unit bersirine.
- **Audio Prosedural, Minimap & Save/Load:** Musik latar dan SFX berbasis Web Audio API, minimap & peta penuh (`M`), serta penyimpanan otomatis ke `localStorage`.

## Kontrol Utama
| Tombol | Aksi |
| :--- | :--- |
| `W A S D` | Jalan kaki / Kayuh & kemudi sepeda |
| `Shift` | Lari cepat (*sprint*) / Boost kayuhan |
| `Spasi` | Lompat / Tahan-lepas untuk *bunny hop* |
| `E` | Interaksi (pintu, kasur, kulkas, lemari, NPC, sepeda, toko) |
| `F` / `Klik Kiri` | Pukulan kombo 3-hit |
| `X` / `C` | *Rail Grind* / *Wheelie Manual* |
| `B` / `K` | Panggil sepeda / Teleport ke Skate Park |
| `J` / `U` | Ambil order kurir / Ubah cuaca (Cerah & Hujan) |
| `V` / `M` | Ganti kamera (1st/3rd Person) / Peta Kota Penuh |
| `T` / `Esc` | Percepat waktu / Menu Jeda |

## Instalasi & Menjalankan
```bash
npm install
npm run dev
```
Buka `http://localhost:5173` di browser desktop (Chrome, Firefox, atau Edge).

## Tech Stack
- **TypeScript** & **Vite**
- **Three.js** (Render 3D)
- **Rapier3D WASM** (`@dimforge/rapier3d-compat`)
- **Web Audio API** (Audio prosedural tanpa aset eksternal)
