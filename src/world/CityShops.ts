import * as THREE from 'three';
import {
  BIKE_COLOR_CATALOG,
  ECONOMY_BALANCE,
  SHOP_LOCATIONS,
} from '../config/m9Balance';

export type ShopZoneKind = 'bikeShop' | 'minimarket' | 'courierHub' | null;

export interface CityShopCallbacks {
  onBuyMinimarketCombo: () => void;
  onBuyBikeColor: (hex: number, price: number, label: string) => void;
  onBuyBikeUpgrade: () => void;
  onStartDeliveryMission: () => void;
}

export class CityShops {
  private modalOverlay: HTMLDivElement;
  private isOpen = false;
  private callbacks: CityShopCallbacks;

  constructor(scene: THREE.Scene, callbacks: CityShopCallbacks) {
    this.callbacks = callbacks;

    // 1. Bangun Kios Bike Shop di Area Hijau Barat Jalan Pusat Kota
    this.buildKiosk(
      scene,
      SHOP_LOCATIONS.bikeShop.x,
      SHOP_LOCATIONS.bikeShop.z,
      SHOP_LOCATIONS.bikeShop.rotY,
      0x0284c7,
      0x38bdf8,
      'BIKE SHOP'
    );

    // 2. Bangun Kios Minimarket di Area Hijau Timur Jalan Pusat Kota
    this.buildKiosk(
      scene,
      SHOP_LOCATIONS.minimarket.x,
      SHOP_LOCATIONS.minimarket.z,
      SHOP_LOCATIONS.minimarket.rotY,
      0xea580c,
      0xfacc15,
      'MINIMARKET'
    );

    // 3. Bangun Pos Kurir Sepeda di Area Hijau Barat Jalan Selatan
    this.buildKiosk(
      scene,
      SHOP_LOCATIONS.courierHub.x,
      SHOP_LOCATIONS.courierHub.z,
      SHOP_LOCATIONS.courierHub.rotY,
      0x16a34a,
      0x4ade80,
      'POS KURIR'
    );

    // 4. Modal UI Toko Sepeda (Bike Shop)
    this.modalOverlay = document.createElement('div');
    this.modalOverlay.id = 'bikeshop-modal-overlay';
    this.modalOverlay.className = 'menu-backdrop';
    document.body.appendChild(this.modalOverlay);
  }

  private buildKiosk(
    scene: THREE.Scene,
    x: number,
    z: number,
    rotY: number,
    wallHex: number,
    trimHex: number,
    _tag: string
  ): void {
    const group = new THREE.Group();
    group.userData.isBuilding = true;

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.14, 5.2),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 })
    );
    base.position.y = 0.07;

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 2.7, 4.4),
      new THREE.MeshStandardMaterial({ color: wallHex, roughness: 0.65 })
    );
    body.position.set(-0.2, 1.42, 0);
    body.castShadow = true;
    body.receiveShadow = true;

    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 1.05, 3.6),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 })
    );
    counter.position.set(1.55, 0.6, 0);

    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.16, 4.2),
      new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.4 })
    );
    awning.position.set(1.75, 2.45, 0);
    awning.rotation.z = -0.22;

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.28, 4.8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
    );
    roof.position.set(-0.2, 2.9, 0);

    group.add(base, body, counter, awning, roof);
    group.position.set(x, 0, z);
    group.rotation.y = rotY;
    scene.add(group);
  }

  public getNearbyInteraction(playerPos: {
    x: number;
    y: number;
    z: number;
  }): { kind: ShopZoneKind; prompt: string } {
    if (playerPos.y > 4) return { kind: null, prompt: '' };
    const r = SHOP_LOCATIONS.interactRadius;

    if (
      Math.hypot(
        playerPos.x - SHOP_LOCATIONS.bikeShop.x,
        playerPos.z - SHOP_LOCATIONS.bikeShop.z
      ) <= r
    ) {
      return {
        kind: 'bikeShop',
        prompt: 'Tekan <strong>E</strong> buka Bengkel & Cat Sepeda (Bike Shop)',
      };
    }

    if (
      Math.hypot(
        playerPos.x - SHOP_LOCATIONS.minimarket.x,
        playerPos.z - SHOP_LOCATIONS.minimarket.z
      ) <= r
    ) {
      return {
        kind: 'minimarket',
        prompt: `Tekan <strong>E</strong> beli Paket Roti & Isotonik (Rp ${ECONOMY_BALANCE.minimarketComboPrice.toLocaleString('id-ID')})`,
      };
    }

    if (
      Math.hypot(
        playerPos.x - SHOP_LOCATIONS.courierHub.x,
        playerPos.z - SHOP_LOCATIONS.courierHub.z
      ) <= r
    ) {
      return {
        kind: 'courierHub',
        prompt: 'Tekan <strong>E</strong> ambil Order Kurir Sepeda (Dapat Rp)',
      };
    }

    return { kind: null, prompt: '' };
  }

  public isBikeShopOpen(): boolean {
    return this.isOpen;
  }

  public closeBikeShop(): void {
    this.isOpen = false;
    this.modalOverlay.classList.remove('visible');
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  public openBikeShop(state: {
    moneyFormatted: string;
    upgradeLevel: number;
    nextUpgradeCost: number | null;
    currentColorHex: number;
  }): void {
    this.isOpen = true;
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }

    const colorButtonsHtml = BIKE_COLOR_CATALOG.map((c) => {
      const isEquipped = c.hex === state.currentColorHex;
      const hexCss = `#${c.hex.toString(16).padStart(6, '0')}`;
      return `
        <button class="menu-btn shop-color-btn" data-hex="${c.hex}" data-price="${c.price}" data-name="${c.name}" type="button" style="flex-direction:row;justify-content:space-between;">
          <span style="display:flex;align-items:center;gap:8px;">
            <span style="width:14px;height:14px;border-radius:50%;background:${hexCss};display:inline-block;border:1px solid #fff;"></span>
            ${c.name}
          </span>
          <span>${isEquipped ? 'Terpasang' : 'Rp ' + c.price.toLocaleString('id-ID')}</span>
        </button>
      `;
    }).join('');

    const upgradeLabel =
      state.nextUpgradeCost !== null
        ? `Upgrade Kayuhan Lv.${state.upgradeLevel + 1} (Rp ${state.nextUpgradeCost.toLocaleString('id-ID')})`
        : `Upgrade Kayuhan Maksimal (Lv.${state.upgradeLevel})`;

    this.modalOverlay.innerHTML = `
      <div class="menu-card wide">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <h2 class="menu-heading" style="margin:0;">BIKE SHOP & MODIFIKASI</h2>
          <span style="font-weight:800;color:#4ade80;">Saldo: ${state.moneyFormatted}</span>
        </div>
        <p style="font-size:12.5px;color:#94a3b8;margin-top:0;">Tingkatkan performa kayuhan sepedamu atau ganti warna rangka BMX.</p>
        <button id="btn-shop-upgrade" class="menu-btn primary" type="button" style="margin-bottom:12px;" ${
          state.nextUpgradeCost === null ? 'disabled' : ''
        }>
          ${upgradeLabel}
        </button>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${colorButtonsHtml}
        </div>
        <button id="btn-shop-close" class="menu-btn danger" type="button" style="margin-top:14px;">Tutup Toko [Esc]</button>
      </div>
    `;

    this.modalOverlay.classList.add('visible');

    this.modalOverlay
      .querySelector('#btn-shop-close')!
      .addEventListener('click', () => this.closeBikeShop());

    const upgBtn = this.modalOverlay.querySelector('#btn-shop-upgrade');
    upgBtn?.addEventListener('click', () => {
      this.callbacks.onBuyBikeUpgrade();
    });

    this.modalOverlay.querySelectorAll('.shop-color-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLElement;
        this.callbacks.onBuyBikeColor(
          Number(el.dataset.hex),
          Number(el.dataset.price),
          el.dataset.name ?? 'Cat Sepeda'
        );
      });
    });
  }
}
