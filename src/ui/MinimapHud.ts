import { CITY_BALANCE, HOUSE_BALANCE, NPC_BALANCE } from '../config/balance';
import { SHOP_LOCATIONS } from '../config/m9Balance';

export interface MapMarkerEntity {
  playerPos: { x: number; z: number };
  playerHeading: number;
  bikePos: { x: number; z: number };
  skateParkCenter: { x: number; z: number };
  npcPositions: Array<{ x: number; z: number; isHostile: boolean }>;
  zoneName: string;
  deliveryTarget?: { x: number; z: number } | null;
}

export class MinimapHud {
  private miniWrap: HTMLDivElement;
  private miniCanvas: HTMLCanvasElement;
  private miniCtx: CanvasRenderingContext2D;
  private fullOverlay: HTMLDivElement;
  private fullCanvas: HTMLCanvasElement;
  private fullCtx: CanvasRenderingContext2D;
  private fullZoneLabel: HTMLSpanElement;
  private isFullOpen = false;

  constructor() {
    // 1. Minimap Radar di Sudut Kanan Bawah
    this.miniWrap = document.createElement('div');
    this.miniWrap.id = 'minimap-hud-wrap';
    this.miniWrap.innerHTML = `
      <canvas id="minimap-canvas" width="152" height="152"></canvas>
      <div class="minimap-badge">[M] Peta Kota</div>
    `;
    document.body.appendChild(this.miniWrap);

    this.miniCanvas = this.miniWrap.querySelector('#minimap-canvas')!;
    this.miniCtx = this.miniCanvas.getContext('2d')!;

    // 2. Modal Peta Kota Penuh (Tombol M)
    this.fullOverlay = document.createElement('div');
    this.fullOverlay.id = 'fullmap-overlay';
    this.fullOverlay.innerHTML = `
      <div class="fullmap-card">
        <div class="fullmap-header">
          <div>
            <h2>PETA KOTA • BIKE LIFE CITY</h2>
            <span id="fullmap-zone-text">Lokasi: Perumahan</span>
          </div>
          <button id="fullmap-close-btn" type="button">Tutup [M / Esc]</button>
        </div>
        <div class="fullmap-body">
          <canvas id="fullmap-canvas" width="460" height="460"></canvas>
          <div class="fullmap-legend">
            <h3>Legenda Lokasi</h3>
            <div class="legend-item"><span class="dot player"></span> Posisi Kamu</div>
            <div class="legend-item"><span class="dot bike"></span> Sepeda Utama</div>
            <div class="legend-item"><span class="dot house"></span> Rumah Pemain (Perumahan)</div>
            <div class="legend-item"><span class="dot skate"></span> Skate Park (Arena Trik)</div>
            <div class="legend-item"><span class="dot warung"></span> Warung Pak Joko (Pusat Kota)</div>
            <div class="legend-item"><span class="dot park"></span> Taman Kota (Barat Laut)</div>
            <div class="legend-item"><span class="dot npc"></span> Warga Aktif</div>
            <p class="legend-tip">Tips: Tekan <strong>K</strong> saat berkendara atau berjalan kaki untuk langsung menuju gerbang Skate Park.</p>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(this.fullOverlay);

    this.fullCanvas = this.fullOverlay.querySelector('#fullmap-canvas')!;
    this.fullCtx = this.fullCanvas.getContext('2d')!;
    this.fullZoneLabel = this.fullOverlay.querySelector('#fullmap-zone-text')!;

    this.fullOverlay
      .querySelector('#fullmap-close-btn')!
      .addEventListener('click', () => this.setFullMapOpen(false));
  }

  public isFullMapOpen(): boolean {
    return this.isFullOpen;
  }

  public toggleFullMap(): boolean {
    this.setFullMapOpen(!this.isFullOpen);
    return this.isFullOpen;
  }

  public setFullMapOpen(open: boolean): void {
    this.isFullOpen = open;
    this.fullOverlay.classList.toggle('visible', open);
    if (open && document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  private drawWorldGeometry(
    ctx: CanvasRenderingContext2D,
    size: number,
    scale: number,
    centerX: number,
    centerZ: number,
    skateParkCenter: { x: number; z: number }
  ): void {
    const toScreen = (wx: number, wz: number) => ({
      x: size / 2 + (wx - centerX) * scale,
      y: size / 2 + (wz - centerZ) * scale,
    });

    // Latar rumput hijau kota
    ctx.fillStyle = '#1e3a2f';
    ctx.fillRect(0, 0, size, size);

    // Zona Taman Kota (Barat Laut)
    const parkTL = toScreen(-210, -210);
    ctx.fillStyle = '#166534';
    ctx.fillRect(parkTL.x, parkTL.y, 120 * scale, 120 * scale);

    // Zona Perumahan (Barat Daya)
    const resTL = toScreen(-210, 95);
    ctx.fillStyle = '#293548';
    ctx.fillRect(resTL.x, resTL.y, 115 * scale, 115 * scale);

    // Zona Skate Park
    const spTL = toScreen(skateParkCenter.x - 38, skateParkCenter.z - 38);
    ctx.fillStyle = '#475569';
    ctx.fillRect(spTL.x, spTL.y, 76 * scale, 76 * scale);

    // Jaringan Jalan Utama Kota
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(3, CITY_BALANCE.roadWidth * scale);
    const roadXList = [-120,0,120];
    const roadZList = [-120,0,120];
    for (const rz of roadZList) {
      const h1 = toScreen(-160, rz);
      const h2 = toScreen(160, rz);
      ctx.beginPath();
      ctx.moveTo(h1.x, h1.y);
      ctx.lineTo(h2.x, h2.y);
      ctx.stroke();
    }
    for (const rx of roadXList) {
      const v1 = toScreen(rx, -160);
      const v2 = toScreen(rx, 160);
      ctx.beginPath();
      ctx.moveTo(v1.x, v1.y);
      ctx.lineTo(v2.x, v2.y);
      ctx.stroke();
    }

    // Batas Luar Peta
    const bTL = toScreen(-290, -290);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(bTL.x, bTL.y, 580 * scale, 580 * scale);
  }

  private drawLandmarkDot(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: string,
    label?: string
  ): void {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (label) {
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(label, x + 8, y + 4);
    }
  }

  public update(data: MapMarkerEntity): void {
    // === 1. GAMBAR MINIMAP RADAR ===
    const mSize = this.miniCanvas.width;
    const mScale = 0.62;
    const mCtx = this.miniCtx;

    mCtx.save();
    mCtx.clearRect(0, 0, mSize, mSize);
    mCtx.beginPath();
    mCtx.arc(mSize / 2, mSize / 2, mSize / 2 - 2, 0, Math.PI * 2);
    mCtx.clip();

    this.drawWorldGeometry(
      mCtx,
      mSize,
      mScale,
      data.playerPos.x,
      data.playerPos.z,
      data.skateParkCenter
    );

    const toMini = (wx: number, wz: number) => ({
      x: mSize / 2 + (wx - data.playerPos.x) * mScale,
      y: mSize / 2 + (wz - data.playerPos.z) * mScale,
    });

    // NPC aktif
    for (const npc of data.npcPositions) {
      const p = toMini(npc.x, npc.z);
      mCtx.fillStyle = npc.isHostile ? '#ef4444' : '#cbd5e1';
      mCtx.beginPath();
      mCtx.arc(p.x, p.y, 2.3, 0, Math.PI * 2);
      mCtx.fill();
    }

    // Landmark
    const housePt = toMini(
      HOUSE_BALANCE.exteriorDoorPos.x,
      HOUSE_BALANCE.exteriorDoorPos.z
    );
    this.drawLandmarkDot(mCtx, housePt.x, housePt.y, '#22c55e');

    const warungPt = toMini(
      NPC_BALANCE.warungPosition.x,
      NPC_BALANCE.warungPosition.z
    );
    this.drawLandmarkDot(mCtx, warungPt.x, warungPt.y, '#fb923c');

    const skatePt = toMini(data.skateParkCenter.x, data.skateParkCenter.z);
    this.drawLandmarkDot(mCtx, skatePt.x, skatePt.y, '#facc15');

    const bShopPt = toMini(SHOP_LOCATIONS.bikeShop.x, SHOP_LOCATIONS.bikeShop.z);
    this.drawLandmarkDot(mCtx, bShopPt.x, bShopPt.y, '#0ea5e9');

    const mmPt = toMini(SHOP_LOCATIONS.minimarket.x, SHOP_LOCATIONS.minimarket.z);
    this.drawLandmarkDot(mCtx, mmPt.x, mmPt.y, '#f97316');

    if (data.deliveryTarget) {
      const delPt = toMini(data.deliveryTarget.x, data.deliveryTarget.z);
      this.drawLandmarkDot(mCtx, delPt.x, delPt.y, '#22c55e');
    }

    const bikePt = toMini(data.bikePos.x, data.bikePos.z);
    this.drawLandmarkDot(mCtx, bikePt.x, bikePt.y, '#38bdf8');

    // Penanda Pemain di tengah radar
    mCtx.save();
    mCtx.translate(mSize / 2, mSize / 2);
    mCtx.rotate(-data.playerHeading);
    mCtx.fillStyle = '#ffffff';
    mCtx.beginPath();
    mCtx.moveTo(0, 7);
    mCtx.lineTo(-5, -5);
    mCtx.lineTo(0, -2.5);
    mCtx.lineTo(5, -5);
    mCtx.closePath();
    mCtx.fill();
    mCtx.restore();

    mCtx.restore();

    // === 2. GAMBAR PETA PENUH JIKA TERBUKA ===
    if (!this.isFullOpen) return;

    this.fullZoneLabel.textContent = `Zona Saat Ini: ${data.zoneName} (${Math.round(
      data.playerPos.x
    )}, ${Math.round(data.playerPos.z)})`;

    const fSize = this.fullCanvas.width;
    const fScale = fSize / 600;
    const fCtx = this.fullCtx;

    fCtx.clearRect(0, 0, fSize, fSize);
    this.drawWorldGeometry(fCtx, fSize, fScale, 0, 0, data.skateParkCenter);

    const toFull = (wx: number, wz: number) => ({
      x: fSize / 2 + wx * fScale,
      y: fSize / 2 + wz * fScale,
    });

    for (const npc of data.npcPositions) {
      const p = toFull(npc.x, npc.z);
      fCtx.fillStyle = npc.isHostile ? '#ef4444' : '#94a3b8';
      fCtx.beginPath();
      fCtx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      fCtx.fill();
    }

    const fHouse = toFull(
      HOUSE_BALANCE.exteriorDoorPos.x,
      HOUSE_BALANCE.exteriorDoorPos.z
    );
    this.drawLandmarkDot(fCtx, fHouse.x, fHouse.y, '#22c55e', 'Rumah');

    const fWarung = toFull(
      NPC_BALANCE.warungPosition.x,
      NPC_BALANCE.warungPosition.z
    );
    this.drawLandmarkDot(fCtx, fWarung.x, fWarung.y, '#fb923c', 'Warung');

    const fSkate = toFull(data.skateParkCenter.x, data.skateParkCenter.z);
    this.drawLandmarkDot(fCtx, fSkate.x, fSkate.y, '#facc15', 'Skate Park');

    const fBShop = toFull(SHOP_LOCATIONS.bikeShop.x, SHOP_LOCATIONS.bikeShop.z);
    this.drawLandmarkDot(fCtx, fBShop.x, fBShop.y, '#0ea5e9', 'Bike Shop');

    const fMmarket = toFull(SHOP_LOCATIONS.minimarket.x, SHOP_LOCATIONS.minimarket.z);
    this.drawLandmarkDot(fCtx, fMmarket.x, fMmarket.y, '#f97316', 'Minimarket');

    const fCourier = toFull(SHOP_LOCATIONS.courierHub.x, SHOP_LOCATIONS.courierHub.z);
    this.drawLandmarkDot(fCtx, fCourier.x, fCourier.y, '#4ade80', 'Pos Kurir');

    if (data.deliveryTarget) {
      const fDel = toFull(data.deliveryTarget.x, data.deliveryTarget.z);
      this.drawLandmarkDot(fCtx, fDel.x, fDel.y, '#22c55e', 'Tujuan Paket');
    }

    const fPark = toFull(-150, -150);
    this.drawLandmarkDot(fCtx, fPark.x, fPark.y, '#4ade80', 'Taman Kota');

    const fBike = toFull(data.bikePos.x, data.bikePos.z);
    this.drawLandmarkDot(fCtx, fBike.x, fBike.y, '#38bdf8', 'Sepeda');

    const fPlayer = toFull(data.playerPos.x, data.playerPos.z);
    fCtx.save();
    fCtx.translate(fPlayer.x, fPlayer.y);
    fCtx.rotate(-data.playerHeading);
    fCtx.fillStyle = '#ffffff';
    fCtx.beginPath();
    fCtx.moveTo(0, 9);
    fCtx.lineTo(-6, -6);
    fCtx.lineTo(0, -3);
    fCtx.lineTo(6, -6);
    fCtx.closePath();
    fCtx.fill();
    fCtx.restore();
  }
}
