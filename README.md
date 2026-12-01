# Bike Life City

Game simulasi 3D open-world berperspektif orang ketiga yang berfokus pada eksplorasi kota kecil, rutinitas harian, dan atraksi sepeda di skate park.

## Instalasi & Menjalankan

~~~bash
npm install
npm run dev
~~~

Buka alamat http://localhost:5173 di browser desktop (Chrome/Firefox/Edge).

## Status Milestone
- [x] M1: Setup proyek, render scene 3D, kamera orang ketiga, gerak karakter (jalan, lari, lompat) dengan deteksi tabrakan dasar.
- [ ] M2: Peta kota dasar (jalan, bangunan blok, trotoar), siklus siang-malam, pencahayaan & bayangan.

## Keputusan Teknis (M1)
1. Fisika Karakter (@dimforge/rapier3d-compat): Menggunakan KinematicCharacterController berbasis kapsul agar karakter memiliki fitur auto-step pada tangga rendah, menempel di permukaan, dan tidak tersangkut di sudut balok.
2. Aset Visual: Menggunakan placeholder geometri primitif berwarna (THREE.Group) yang dibungkus di Player.ts sehingga dapat ditukar dengan model .glb pada milestone berikutnya tanpa mengubah logika fisika.
3. Optimasi Grafis: Preset bawaan disetel ke Sedang dengan batas pixel ratio 1.25x serta fitur penurunan kualitas otomatis ke Rendah apabila FPS rata-rata berada di bawah 40.
