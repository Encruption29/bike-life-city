import * as THREE from 'three';
import './style.css';
import { DEFAULT_CONTROLS, TRICK_CONTROLS } from './config/controls';
import { GRAPHICS_CONFIG } from './config/graphics';
import {
  BIKE_BALANCE,
  NPC_BALANCE,
  PLAYER_BALANCE,
  TIME_BALANCE,
  type CameraViewMode,
} from './config/balance';
import { EventBus } from './core/EventBus';
import { InputManager } from './core/InputManager';
import { AssetLoader } from './core/AssetLoader';
import { Engine } from './core/Engine';
import { SaveSystem } from './core/SaveSystem';
import { AudioManager } from './audio/AudioManager';
import { PhysicsSystem } from './systems/PhysicsSystem';
import { DayNightSystem } from './systems/DayNightSystem';
import { NeedsSystem } from './systems/NeedsSystem';
import { TrickSystem } from './systems/TrickSystem';
import { AISystem } from './systems/AISystem';
import { CombatSystem } from './systems/CombatSystem';
import { ParticleSystem } from './systems/ParticleSystem';
import { TrafficSystem } from './systems/TrafficSystem';
import { ECONOMY_BALANCE } from './config/m9Balance';
import { EconomySystem } from './systems/EconomySystem';
import { WeatherSystem } from './systems/WeatherSystem';
import { DeliverySystem } from './systems/DeliverySystem';
import { WantedSystem } from './systems/WantedSystem';
import { CityShops } from './world/CityShops';
import { M9Hud } from './ui/M9Hud';
import { CityWorld } from './world/CityWorld';
import { PlayerHouse } from './world/PlayerHouse';
import { SkatePark } from './world/SkatePark';
import { cleanTreesNearBuildings } from './world/TreeCleaner';
import { Player } from './entities/Player';
import { Bike } from './entities/Bike';
import { DebugHud } from './ui/DebugHud';
import { NeedsHud } from './ui/NeedsHud';
import { TrickHud } from './ui/TrickHud';
import { DialogUi } from './ui/DialogUi';
import { CombatHud } from './ui/CombatHud';
import { MinimapHud } from './ui/MinimapHud';
import { GameMenus } from './ui/GameMenus';

function getCurrentGameHour(dayNight: DayNightSystem): number {
  const dn = dayNight as unknown as {
    getHour?: () => number;
    currentHour?: number;
    hour?: number;
    getFormattedTime?: () => string;
  };
  if (typeof dn.getHour === 'function') return dn.getHour();
  if (typeof dn.currentHour === 'number') return dn.currentHour;
  if (typeof dn.hour === 'number') return dn.hour;
  if (typeof dn.getFormattedTime === 'function') {
    const match = dn.getFormattedTime().match(/(\d{1,2}):(\d{2})/);
    if (match) {
      return Number(match[1]) + Number(match[2]) / 60;
    }
  }
  return 10.0;
}

function getCurrentGameDay(dayNight: DayNightSystem): number {
  const dn = dayNight as unknown as {
    getDay?: () => number;
    day?: number;
    currentDay?: number;
  };
  if (typeof dn.getDay === 'function') return dn.getDay();
  if (typeof dn.day === 'number') return dn.day;
  if (typeof dn.currentDay === 'number') return dn.currentDay;
  return 1;
}

function detectSkateParkCenter(city: CityWorld): { x: number; z: number } {
  let sumX = 0;
  let sumZ = 0;
  let count = 0;
  for (let x = -260; x <= 260; x += 20) {
    for (let z = -260; z <= 260; z += 20) {
      if (city.getZoneName(x, z).toLowerCase().includes('skate')) {
        sumX += x;
        sumZ += z;
        count++;
      }
    }
  }
  if (count > 0) {
    return {
      x: Math.round(sumX / count),
      z: Math.round(sumZ / count),
    };
  }
  return { x: 140, z: -140 };
}

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  if (!canvas) {
    throw new Error('Elemen #game-canvas tidak ditemukan di index.html');
  }

  const eventBus = new EventBus();
  const saveSystem = new SaveSystem();
  const initialSettings = saveSystem.loadSettings();
  const audioManager = new AudioManager(eventBus, initialSettings.audio);
  const input = new InputManager(canvas);
  const assetLoader = new AssetLoader();
  const engine = new Engine(canvas, eventBus);
  engine.applyGraphicsQuality(initialSettings.quality);

  const physics = new PhysicsSystem();
  await physics.init();

  const city = new CityWorld(engine.scene, physics);
  const house = new PlayerHouse(engine.scene, physics);
  const trickSystem = new TrickSystem(engine.scene, eventBus);
  const skateParkCenter = detectSkateParkCenter(city);
  const skatePark = new SkatePark(
    engine.scene,
    physics,
    skateParkCenter,
    trickSystem.getSnapshot().highScore
  );

  const dayNight = new DayNightSystem(eventBus);
  const needs = new NeedsSystem(eventBus);
  const aiSystem = new AISystem(
    engine.scene,
    physics,
    eventBus,
    skateParkCenter,
    assetLoader
  );
  const combatSystem = new CombatSystem(
    engine.scene,
    canvas,
    eventBus,
    aiSystem
  );
  const particleSystem = new ParticleSystem(engine.scene, eventBus);
  const trafficSystem = new TrafficSystem(engine.scene, [-120,0,120], [-120,0,120], 12, 160);
  const economySystem = new EconomySystem();
  const weatherSystem = new WeatherSystem(engine.scene);
  const deliverySystem = new DeliverySystem(engine.scene);
  const wantedSystem = new WantedSystem(engine.scene);
  const m9Hud = new M9Hud();

  const cityShops = new CityShops(engine.scene, {
    onBuyMinimarketCombo: () => {
      if (!economySystem.spendMoney(ECONOMY_BALANCE.minimarketComboPrice)) {
        needsHud.showToast('Saldo Rp tidak cukup untuk belanja di Minimarket!');
        return;
      }
      audioManager.playEat();
      needs.eat();
      needs.drink();
      needsHud.showToast(
        `Membeli Paket Roti & Isotonik (-Rp ${ECONOMY_BALANCE.minimarketComboPrice.toLocaleString('id-ID')})`
      );
    },
    onBuyBikeColor: (hex, price, label) => {
      if (economySystem.getBikeColorHex() === hex) {
        needsHud.showToast('Warna sepeda ini sudah terpasang.');
        return;
      }
      if (!economySystem.spendMoney(price)) {
        needsHud.showToast('Saldo Rp tidak cukup untuk cat sepeda!');
        return;
      }
      economySystem.setBikeColorHex(hex);
      bike.applyCustomFrameColor(hex);
      audioManager.playTrickLand(true);
      needsHud.showToast(`Sepeda dicat ${label} (-Rp ${price.toLocaleString('id-ID')})`);
      cityShops.openBikeShop({
        moneyFormatted: economySystem.formatRupiah(),
        upgradeLevel: economySystem.getBikeUpgradeLevel(),
        nextUpgradeCost: economySystem.getNextUpgradeCost(),
        currentColorHex: economySystem.getBikeColorHex(),
      });
    },
    onBuyBikeUpgrade: () => {
      const cost = economySystem.getNextUpgradeCost();
      if (cost === null) return;
      if (!economySystem.purchaseBikeUpgrade()) {
        needsHud.showToast('Saldo Rp tidak cukup untuk upgrade sepeda!');
        return;
      }
      audioManager.playTrickLand(true);
      needsHud.showToast(
        `Upgrade Sepeda ke Level ${economySystem.getBikeUpgradeLevel()} (-Rp ${cost.toLocaleString('id-ID')})`
      );
      cityShops.openBikeShop({
        moneyFormatted: economySystem.formatRupiah(),
        upgradeLevel: economySystem.getBikeUpgradeLevel(),
        nextUpgradeCost: economySystem.getNextUpgradeCost(),
        currentColorHex: economySystem.getBikeColorHex(),
      });
    },
    onStartDeliveryMission: () => {
      if (deliverySystem.hasActiveMission()) {
        needsHud.showToast('Selesaikan dulu misi kurir yang sedang aktif!');
        return;
      }
      const m = deliverySystem.startNewMission(player.getPosition());
      audioManager.playUiClick(660);
      needsHud.showToast(
        `Misi Kurir: Antar paket ke ${m.label} dalam ${m.timeRemaining} detik!`
      );
    },
  });

  cleanTreesNearBuildings(engine.scene, physics);

  const player = new Player(engine.scene, physics, eventBus, assetLoader);
  const bike = new Bike(engine.scene, physics, eventBus, assetLoader);
  (window as unknown as { __getCamFocusPos?: () => THREE.Vector3 | null }).__getCamFocusPos = () => {
    const pRec = player as unknown as {
      isRiding?: boolean;
      riding?: boolean;
      getPosition?: () => THREE.Vector3;
      position?: THREE.Vector3;
    };
    const bRec = bike as unknown as { getPosition?: () => THREE.Vector3; position?: THREE.Vector3 };
    const riding = Boolean(pRec.isRiding || pRec.riding);
    if (riding && bRec) {
      const bp = typeof bRec.getPosition === 'function' ? bRec.getPosition() : bRec.position;
      if (bp) return new THREE.Vector3(bp.x, bp.y + 1.15, bp.z);
    }
    const pp = typeof pRec.getPosition === 'function' ? pRec.getPosition() : pRec.position;
    return pp ? new THREE.Vector3(pp.x, pp.y + 1.35, pp.z) : null;
  };
  const hud = new DebugHud();
  const needsHud = new NeedsHud();
  const trickHud = new TrickHud();
  const combatHud = new CombatHud();
  const minimapHud = new MinimapHud();

  const boostOverlay = document.createElement('div');
  boostOverlay.id = 'boost-speed-overlay';
  document.body.appendChild(boostOverlay);
  const slowMoOverlay = document.createElement('div');
  slowMoOverlay.id = 'slowmo-flash-overlay';
  document.body.appendChild(slowMoOverlay);

  const performSave = (silent = false) => {
    const pPos = player.getPosition();
    const bPos = bike.getPosition();
    const currentZone = house.isInside(pPos)
      ? 'Dalam Rumah'
      : skatePark.isInsidePark(pPos)
      ? 'Skate Park'
      : city.getZoneName(pPos.x, pPos.z);

    const needsAny = needs as unknown as {
      getSnapshot?: () => { energy: number; hunger: number; thirst: number };
      energy?: number;
      hunger?: number;
      thirst?: number;
    };
    const nSnap =
      typeof needsAny.getSnapshot === 'function'
        ? needsAny.getSnapshot()
        : {
            energy: needsAny.energy ?? 85,
            hunger: needsAny.hunger ?? 80,
            thirst: needsAny.thirst ?? 80,
          };

    const ok = saveSystem.writeSave({
      zoneName: currentZone,
      playerPos: { x: pPos.x, y: pPos.y, z: pPos.z },
      playerHeading: player.getHeading(),
      bikePos: { x: bPos.x, y: bPos.y, z: bPos.z },
      bikeHeading: bike.getHeading(),
      needs: nSnap,
      day: getCurrentGameDay(dayNight),
      hour: getCurrentGameHour(dayNight),
      money: economySystem.getMoney(),
      bikeUpgradeLevel: economySystem.getBikeUpgradeLevel(),
      bikeColorHex: economySystem.getBikeColorHex(),
      outfitIndex: player.getOutfitIndex(),
    });

    if (ok) {
      gameMenus.refreshSaveMeta(saveSystem.loadSave());
      if (!silent) {
        needsHud.showToast('Progres permainan berhasil disimpan!');
      }
    }
  };

  const applySavedProgress = () => {
    const data = saveSystem.loadSave();
    if (!data) return;

    if (player.isRidingBike()) {
      player.dismountBike();
    }
    player.teleportTo(data.playerPos, data.playerHeading);
    bike.summonNear(data.bikePos, data.bikeHeading);

    const needsMut = needs as unknown as {
      energy?: number;
      hunger?: number;
      thirst?: number;
    };
    if (typeof needsMut.energy === 'number') needsMut.energy = data.needs.energy;
    if (typeof needsMut.hunger === 'number') needsMut.hunger = data.needs.hunger;
    if (typeof needsMut.thirst === 'number') needsMut.thirst = data.needs.thirst;

    const dnMut = dayNight as unknown as {
      day?: number;
      currentDay?: number;
      hour?: number;
      currentHour?: number;
    };
    if (typeof dnMut.day === 'number') dnMut.day = data.day;
    if (typeof dnMut.currentDay === 'number') dnMut.currentDay = data.day;
    if (typeof dnMut.hour === 'number') dnMut.hour = data.hour;
    if (typeof dnMut.currentHour === 'number') dnMut.currentHour = data.hour;

    economySystem.restoreState({
      money: data.money,
      bikeUpgradeLevel: data.bikeUpgradeLevel,
      bikeColorHex: data.bikeColorHex,
    });
    bike.applyCustomFrameColor(economySystem.getBikeColorHex());
    bike.setUpgradeLevel(economySystem.getBikeUpgradeLevel());
    if (typeof data.outfitIndex === 'number') {
      player.applyOutfit(data.outfitIndex);
    }
    needsHud.showToast(`Memuat progres Hari ke-${data.day} (${data.zoneName})`);
  };

  const gameMenus = new GameMenus(
    initialSettings,
    saveSystem.loadSave(),
    {
      onStartNewGame: () => {
        audioManager.unlock();
        audioManager.playUiClick(620);
        if (player.isRidingBike()) player.dismountBike();
        player.teleportTo(PLAYER_BALANCE.spawnPosition, 0);
        bike.summonNear(BIKE_BALANCE.spawnPosition, 0);
        combatSystem.healPlayerFull();
        economySystem.restoreState({
          money: ECONOMY_BALANCE.initialMoney,
          bikeUpgradeLevel: 0,
          bikeColorHex: 0xdc2626,
        });
        bike.applyCustomFrameColor(0xdc2626);
        wantedSystem.clearWanted();
        deliverySystem.cancelMission();
        canvas.requestPointerLock();
      },
      onContinueSave: () => {
        audioManager.unlock();
        audioManager.playUiClick(680);
        applySavedProgress();
        canvas.requestPointerLock();
      },
      onResumeGame: () => {
        audioManager.unlock();
        audioManager.playUiClick(540);
        canvas.requestPointerLock();
      },
      onManualSave: () => {
        audioManager.playUiClick(700);
        performSave(false);
      },
      onSettingsChanged: (newSettings) => {
        engine.applyGraphicsQuality(newSettings.quality);
        audioManager.setMasterVolume(newSettings.audio.masterVolume);
        audioManager.setMusicVolume(newSettings.audio.musicVolume);
        audioManager.setSfxVolume(newSettings.audio.sfxVolume);
        saveSystem.saveSettings(newSettings);
      },
    }
  );

  const triggerVendorSnack = () => {
    if (
      economySystem.canAfford(ECONOMY_BALANCE.warungSnackPrice) &&
      aiSystem.consumeVendorSnack()
    ) {
      economySystem.spendMoney(ECONOMY_BALANCE.warungSnackPrice);
      needs.eat();
      needs.drink();
      needsHud.showToast(
        `Menikmati hidangan warung (+${NPC_BALANCE.vendorSnackHungerRestore}% Kenyang & +${NPC_BALANCE.vendorSnackThirstRestore}% Hidrasi)`
      );
    }
  };

  const dialogUi = new DialogUi({
    onNext: () => {
      aiSystem.startOrAdvanceDialog(player.getPosition());
    },
    onClose: () => {
      aiSystem.closeDialog();
    },
    onVendorSnack: triggerVendorSnack,
  });

  let cameraMode: CameraViewMode = 'thirdPerson';
  let autoSaveTimer = 30.0;
  let slowMoTimer = 0;
  let prevBikePos = new THREE.Vector3(
    bike.getPosition().x,
    bike.getPosition().y,
    bike.getPosition().z
  );

  eventBus.on('time:nightToggled', ({ isNight }) => {
    city.setNightLights(isNight);
    house.setNightMode(isNight);
  });

  eventBus.on('highscore:updated', ({ highScore }) => {
    skatePark.updateLeaderboard(highScore);
    needsHud.showToast(
      `Rekor Baru Skate Park: ${highScore.toLocaleString('id-ID')} PTS!`
    );
  });

  eventBus.on('trick:landed', ({ totalPoints, rating }) => {
    if (rating === 'Clean' && totalPoints >= ECONOMY_BALANCE.slowMoMinScore) {
      slowMoTimer = ECONOMY_BALANCE.slowMoDuration;
      needsHud.showToast(`SUPER COMBO ${totalPoints.toLocaleString('id-ID')} PTS! Slow-Motion!`);
    }
    if (rating === 'Clean' && totalPoints >= ECONOMY_BALANCE.trickCashThreshold) {
      const cashBonus = Math.floor(totalPoints / ECONOMY_BALANCE.trickCashDivisor) * 100;
      if (cashBonus > 0) {
        economySystem.addMoney(cashBonus);
        needsHud.showToast(`Bonus Trik Bersih: +Rp ${cashBonus.toLocaleString('id-ID')}!`);
      }
    }
    const b = bike.getPosition();
    particleSystem.emitBurst({ x: b.x, y: b.y - 0.35, z: b.z }, 12, 0x38bdf8, 3.2, 0.55, 'spark');
  });

  eventBus.on('combat:npcHit', ({ npcId, comboStep }) => {
    const newStars = wantedSystem.reportCrime(player.getPosition());
    if (newStars > 0) {
      needsHud.showToast(`PERINGATAN POLISI: Wanted ★${newStars}!`);
    }
    const hitNpc = aiSystem.getActiveNpcs().find((n) => n.id === npcId);
    if (hitNpc) {
      const pos = hitNpc.getPosition();
      particleSystem.emitBurst(
        { x: pos.x, y: pos.y + 0.35, z: pos.z },
        comboStep === 3 ? 12 : 6,
        comboStep === 3 ? 0xfacc15 : 0xf8fafc,
        comboStep === 3 ? 3.8 : 2.5,
        0.4,
        'spark'
      );
    }
  });

  eventBus.on('combat:npcKnockedOut', ({ npcId }) => {
    const koNpc = aiSystem.getActiveNpcs().find((n) => n.id === npcId);
    if (koNpc) {
      particleSystem.emitKoStars(koNpc.getPosition());
    }
  });

  let lowFpsTimer = 0;

  engine.startLoop((dt: number) => {
    // Unlock audio saat klik/tombol pertama
    if (
      input.isKeyJustPressed('KeyW') ||
      input.isKeyJustPressed('KeyE') ||
      input.isKeyJustPressed('Space')
    ) {
      audioManager.unlock();
    }

    // Toggle Peta Kota Penuh (Tombol M)
    if (!gameMenus.isBlockingGameplay() && input.isKeyJustPressed('KeyM')) {
      audioManager.playUiClick(520);
      const opened = minimapHud.toggleFullMap();
      if (opened) {
        gameMenus.notifyTutorialCondition(4);
      } else {
        canvas.requestPointerLock();
      }
      input.endFrame();
      return;
    }

    // Toggle Menu Jeda (Tombol Esc)
    if (input.isKeyJustPressed('KeyU')) {
      const w = weatherSystem.toggleWeather();
      audioManager.playUiClick(580);
      needsHud.showToast(`Cuaca berubah menjadi: ${w}`);
    }

    if (input.isKeyJustPressed('KeyJ') && !gameMenus.isBlockingGameplay()) {
      if (!deliverySystem.hasActiveMission()) {
        const m = deliverySystem.startNewMission(player.getPosition());
        audioManager.playUiClick(660);
        needsHud.showToast(`Order Kurir: Antar ke ${m.label} (+Rp ${m.reward.toLocaleString('id-ID')})`);
      }
    }

    if (input.isKeyJustPressed('Escape')) {
      if (cityShops.isBikeShopOpen()) {
        cityShops.closeBikeShop();
        canvas.requestPointerLock();
        input.endFrame();
        return;
      }
      if (minimapHud.isFullMapOpen()) {
        minimapHud.setFullMapOpen(false);
        canvas.requestPointerLock();
      } else if (aiSystem.isDialogOpen()) {
        aiSystem.closeDialog();
      } else {
        const pausedNow = gameMenus.togglePause();
        audioManager.setPaused(pausedNow);
        if (!pausedNow && !gameMenus.isBlockingGameplay()) {
          canvas.requestPointerLock();
        }
      }
      input.endFrame();
      return;
    }

    // Tutup banner tutorial dengan H
    if (input.isKeyJustPressed('KeyH')) {
      gameMenus.dismissTutorial();
    }

    // Jika sedang di Menu Utama, Pause, atau Peta Penuh: hentikan simulasi gameplay
    if (gameMenus.isBlockingGameplay() || minimapHud.isFullMapOpen()) {
      audioManager.setPaused(true);
      const pPos = player.getPosition();
      const bPos = bike.getPosition();
      minimapHud.update({
        playerPos: { x: pPos.x, z: pPos.z },
        playerHeading: player.getHeading(),
        bikePos: { x: bPos.x, z: bPos.z },
        skateParkCenter,
        npcPositions: aiSystem.getActiveNpcs().map((n) => ({
          x: n.getPosition().x,
          z: n.getPosition().z,
          isHostile: n.getState() === 'fight',
        })),
        zoneName: city.getZoneName(pPos.x, pPos.z),
      });
      input.endFrame();
      return;
    }

    audioManager.setPaused(false);

    if (input.isKeyJustPressed(DEFAULT_CONTROLS.qualityLow)) {
      engine.applyGraphicsQuality('low');
    } else if (input.isKeyJustPressed(DEFAULT_CONTROLS.qualityMedium)) {
      engine.applyGraphicsQuality('medium');
    } else if (input.isKeyJustPressed(DEFAULT_CONTROLS.qualityHigh)) {
      engine.applyGraphicsQuality('high');
    }

    if (input.isKeyJustPressed('KeyV')) {
      cameraMode =
        cameraMode === 'thirdPerson' ? 'firstPerson' : 'thirdPerson';
      player.setCameraMode(cameraMode);
      bike.setCameraMode(cameraMode);
      needsHud.showToast(
        cameraMode === 'firstPerson'
          ? 'Kamera: Orang Pertama (1st Person)'
          : 'Kamera: Orang Ketiga (3rd Person)'
      );
    }

    if (
      !combatSystem.isPlayerKnockedOut() &&
      input.isKeyJustPressed(TRICK_CONTROLS.teleportSkatePark)
    ) {
      aiSystem.closeDialog();
      const parkSpawn = skatePark.getEntranceSpawn();
      needsHud.triggerFade(220);
      if (player.isRidingBike()) {
        player.dismountBike();
      }
      player.teleportTo(parkSpawn, Math.PI);
      bike.summonNear(parkSpawn, Math.PI);
      needsHud.showToast('Tiba di Gerbang Skate Park!');
    }

    if (
      engine.getFps() < GRAPHICS_CONFIG.autoDowngradeFpsThreshold &&
      engine.getQuality() !== 'low'
    ) {
      lowFpsTimer += dt;
      if (lowFpsTimer > 4.0) {
        engine.applyGraphicsQuality('low');
        lowFpsTimer = 0;
      }
    } else {
      lowFpsTimer = 0;
    }

    const pPosBefore = player.getPosition();
    const isInsideHouse = house.isInside(pPosBefore);
    const currentHour = getCurrentGameHour(dayNight);

    aiSystem.update(
      dt,
      pPosBefore,
      isInsideHouse,
      currentHour,
      (attackerNpc, dmg) => {
        combatSystem.handleNpcAttackPlayer(attackerNpc, dmg, player, needsHud);
      }
    );

    combatSystem.update(dt, input, player, needsHud, isInsideHouse);

    // Progres tutorial langkah 1 (WASD)
    if (
      input.isKeyDown('KeyW') ||
      input.isKeyDown('KeyA') ||
      input.isKeyDown('KeyS') ||
      input.isKeyDown('KeyD')
    ) {
      gameMenus.notifyTutorialCondition(0);
    }

    if (
      !isInsideHouse &&
      !aiSystem.isDialogOpen() &&
      !combatSystem.isPlayerKnockedOut() &&
      !player.isRidingBike() &&
      !player.isKnockedDown() &&
      input.isKeyJustPressed(DEFAULT_CONTROLS.summonBike)
    ) {
      bike.summonNear(player.getPosition(), player.getHeading());
      needsHud.showToast('Sepeda dipanggil ke dekatmu');
    }

    const bPos = bike.getPosition();
    const distToBike = Math.hypot(
      pPosBefore.x - bPos.x,
      pPosBefore.z - bPos.z
    );
    const houseInteraction = house.getInteraction(
      pPosBefore,
      player.isRidingBike()
    );
    const nearNpc = aiSystem.getNearestTalkableNpc();

    let promptText: string | null = null;
    const interactPressed = input.isKeyJustPressed(DEFAULT_CONTROLS.interact);

    if (combatSystem.isPlayerKnockedOut()) {
      promptText = 'Kamu pingsan — Tunggu hingga siuman kembali';
    } else if (aiSystem.isDialogOpen()) {
      promptText =
        'Sedang berbicara — Tekan <strong>E</strong> lanjut, <strong>X</strong> tutup';
      if (interactPressed) {
        aiSystem.startOrAdvanceDialog(pPosBefore);
      } else if (input.isKeyJustPressed('Digit1')) {
        triggerVendorSnack();
      } else if (input.isKeyJustPressed('KeyX')) {
        aiSystem.closeDialog();
      }
    } else if (player.isKnockedDown()) {
      const reason = bike.getFallReason();
      promptText = reason
        ? `Terjatuh (${reason}) — Tekan <strong>E</strong> untuk bangun`
        : 'Tekan <strong>E</strong> untuk bangun';
      if (interactPressed) {
        player.standUp();
      }
    } else if (houseInteraction) {
      promptText = houseInteraction.prompt;
      if (interactPressed) {
        gameMenus.notifyTutorialCondition(1);
        switch (houseInteraction.action) {
          case 'enter': {
            aiSystem.calmDownFighters();
            needsHud.triggerFade(220);
            player.teleportTo(house.getInteriorSpawn(), -Math.PI / 2);
            eventBus.emit('house:entered', { location: 'Rumah Pemain' });
            needsHud.showToast('Masuk ke Rumah Pemain');
            break;
          }
          case 'exit': {
            needsHud.triggerFade(220);
            player.teleportTo(house.getExteriorExitSpawn(), Math.PI / 2);
            eventBus.emit('house:exited', { location: 'Halaman Rumah' });
            needsHud.showToast('Keluar ke halaman rumah');
            performSave(true);
            break;
          }
          case 'eat': {
            needs.eat();
            combatSystem.healPlayerFull();
            needsHud.showToast('Makan hidangan (+45% Kenyang, HP 100%)');
            break;
          }
          case 'drink': {
            needs.drink();
            needsHud.showToast('Minum air segar (+55% Hidrasi, +5% Energi)');
            break;
          }
          case 'sleep': {
            needsHud.triggerFade(750);
            const hoursToNextMorning =
              currentHour < 5.0
                ? 6.0 - currentHour
                : 24.0 - currentHour + 6.0;

            const sleptHours = needs.sleep(hoursToNextMorning);
            combatSystem.healPlayerFull();
            const halfHourDt = TIME_BALANCE.dayDurationSeconds / 48;
            const steps = Math.max(1, Math.round(hoursToNextMorning * 2));
            for (let s = 0; s < steps; s++) {
              dayNight.update(halfHourDt, false, engine, player.getPosition());
            }
            needsHud.showToast(
              `Tidur ${sleptHours} jam — Bangun pukul 06:00 (Energi & HP 100%)`
            );
            performSave(true);
            break;
          }
          case 'wardrobe': {
            const outfit = player.applyOutfit();
            audioManager.playUiClick(640);
            needsHud.showToast(`Berganti pakaian: ${outfit.name}`);
            performSave(true);
            break;
          }
          case 'blocked_bike': {
            needsHud.showToast('Turun dari sepeda dulu sebelum masuk rumah');
            break;
          }
        }
      }
    } else if (cityShops.getNearbyInteraction(pPosBefore).kind !== null) {
      const shopInfo = cityShops.getNearbyInteraction(pPosBefore);
      promptText = shopInfo.prompt;
      if (interactPressed) {
        if (shopInfo.kind === 'bikeShop') {
          cityShops.openBikeShop({
            moneyFormatted: economySystem.formatRupiah(),
            upgradeLevel: economySystem.getBikeUpgradeLevel(),
            nextUpgradeCost: economySystem.getNextUpgradeCost(),
            currentColorHex: economySystem.getBikeColorHex(),
          });
        } else if (shopInfo.kind === 'minimarket') {
          if (economySystem.spendMoney(ECONOMY_BALANCE.minimarketComboPrice)) {
            audioManager.playEat();
            needs.eat();
            needs.drink();
            needsHud.showToast(
              `Belanja Minimarket (-Rp ${ECONOMY_BALANCE.minimarketComboPrice.toLocaleString('id-ID')})`
            );
          } else {
            needsHud.showToast('Saldo Rp tidak cukup (Butuh Rp 12.000)!');
          }
        } else if (shopInfo.kind === 'courierHub') {
          if (deliverySystem.hasActiveMission()) {
            needsHud.showToast('Selesaikan dulu order kurir yang sedang aktif!');
          } else {
            const m = deliverySystem.startNewMission(pPosBefore);
            audioManager.playUiClick(660);
            needsHud.showToast(
              `Order Kurir Diterima: Antar ke ${m.label} dalam ${m.timeRemaining} dtk!`
            );
          }
        }
      }
    } else if (!player.isRidingBike() && nearNpc) {
      promptText = `Tekan <strong>E</strong> bicara dengan ${nearNpc.name} • <strong>F</strong> pukul`;
      if (interactPressed) {
        aiSystem.startOrAdvanceDialog(pPosBefore);
      }
    } else if (player.isRidingBike()) {
      const trickSnap = trickSystem.getSnapshot();
      if (trickSnap.nearRailLabel) {
        promptText = `Tekan <strong>X</strong> untuk Grind di ${trickSnap.nearRailLabel}`;
      }
      if (interactPressed) {
        player.dismountBike();
      }
    } else if (!isInsideHouse && distToBike <= BIKE_BALANCE.interactDistance) {
      if (bike.isFallen()) {
        promptText = 'Tekan <strong>E</strong> untuk membangunkan sepeda';
        if (interactPressed) {
          bike.pickUp();
          needsHud.showToast('Sepeda ditegakkan kembali');
        }
      } else {
        promptText = 'Tekan <strong>E</strong> untuk naik sepeda';
        if (interactPressed) {
          player.mountBike(bike);
          gameMenus.notifyTutorialCondition(2);
        }
      }
    }

    if (slowMoTimer > 0) {
      slowMoTimer = Math.max(0, slowMoTimer - dt);
    }
    const effectiveDt =
      slowMoTimer > 0 ? dt * ECONOMY_BALANCE.slowMoTimeScale : dt;
    slowMoOverlay.style.opacity = slowMoTimer > 0 ? '1' : '0';

    bike.setUpgradeLevel(economySystem.getBikeUpgradeLevel());
    bike.setWeatherRain(weatherSystem.isRaining());

    const isFastForward = input.isKeyDown(DEFAULT_CONTROLS.fastForwardTime);
    const activePos = player.getPosition();

    dayNight.update(dt, isFastForward, engine, activePos);
    needs.update(
      dt,
      isFastForward,
      player.getActionState(),
      bike.getIsBoosting()
    );

    if (player.isRidingBike()) {
      trickSystem.update(dt, input, bike, true, skatePark);
      bike.updateActive(effectiveDt, input, engine.camera);

      const bikeCollision = aiSystem.handleBikeCollisions(
        dt,
        bike.getPosition(),
        bike.getHeading(),
        true,
        bike.isFallen()
      );
      if (bikeCollision) {
        if (bikeCollision.bothFall) {
          bike.triggerExternalFall(`Tabrakan dengan ${bikeCollision.npcName}`);
          needsHud.showToast(
            `Tabrakan sepeda dengan ${bikeCollision.npcName} — Keduanya terjatuh!`
          );
        } else {
          needsHud.showToast(
            `Menabrak ${bikeCollision.npcName} — Warga terjatuh!`
          );
        }
      }

      if (bike.isFallen()) {
        player.fallOffBike(bike);
      }
      player.update(effectiveDt, input, engine.camera);
    } else {
      aiSystem.handleBikeCollisions(
        dt,
        bike.getPosition(),
        bike.getHeading(),
        false,
        bike.isFallen()
      );
      trickSystem.update(dt, input, bike, false, skatePark);
      bike.updateIdle(dt);
      player.update(effectiveDt, input, engine.camera);
    }

    physics.step();
    particleSystem.update(dt);

    const curHourNow = getCurrentGameHour(dayNight);
    const isNightNow = curHourNow >= 18.2 || curHourNow < 5.8;
    const preTrafficBikePos = bike.getPosition();
    const preTrafficPlayerPos = player.getPosition();
    const estBikeSpeed =
      dt > 0.0001
        ? Math.hypot(
            preTrafficBikePos.x - prevBikePos.x,
            preTrafficBikePos.z - prevBikePos.z
          ) / dt
        : 0;

    trafficSystem.update({
      dt,
      playerPos: preTrafficPlayerPos,
      bikePos: preTrafficBikePos,
      isRidingBike: player.isRidingBike(),
      bikeSpeed: estBikeSpeed,
      npcs: aiSystem.getActiveNpcs(),
      isNight: isNightNow,
      onHonk: () => audioManager.playCarHorn(),
      onBikeCrashCar: ({ x, z }) => {
        bike.summonNear({ x, y: preTrafficBikePos.y, z }, bike.getHeading());
        bike.triggerExternalFall('Menabrak mobil');
        needsHud.showToast('Menabrak mobil di jalan!');
      },
      onPlayerPushOut: ({ x, z }) => {
        if (player.isRidingBike()) {
          bike.summonNear({ x, y: preTrafficBikePos.y, z }, bike.getHeading());
        } else {
          player.teleportTo(
            { x, y: preTrafficPlayerPos.y, z },
            player.getHeading()
          );
        }
      },
    });

    const insideNow = house.isInside(activePos);
    const insideParkNow = skatePark.isInsidePark(activePos);
    if (insideParkNow) {
      gameMenus.notifyTutorialCondition(3);
    }

    const trickSnap = trickSystem.getSnapshot();
    const isGrindingNow = Boolean(
      (trickSnap as unknown as { isGrinding?: boolean }).isGrinding
    );
    if (player.isRidingBike() && isGrindingNow) {
      particleSystem.emitRailSpark(bike.getPosition(), dt);
    }

    // Hitung kecepatan sepeda untuk audio & efek boost
    const curBPos = bike.getPosition();
    const bikeSpeed =
      dt > 0.0001
        ? Math.hypot(curBPos.x - prevBikePos.x, curBPos.z - prevBikePos.z) / dt
        : 0;
    prevBikePos.set(curBPos.x, curBPos.y, curBPos.z);

    boostOverlay.style.opacity =
      player.isRidingBike() && bike.getIsBoosting() && bikeSpeed > 9
        ? '1'
        : '0';

    const actionState = player.getActionState();
    audioManager.update(dt, {
      isWalking: actionState === 'Jalan' || actionState === 'Lari',
      isSprinting: actionState === 'Lari',
      isRidingBike: player.isRidingBike(),
      bikeSpeed,
      isGrinding: isGrindingNow,
      inSkatePark: insideParkNow,
    });

    // Auto-save setiap 30 detik
    autoSaveTimer -= dt;
    if (autoSaveTimer <= 0) {
      performSave(true);
      autoSaveTimer = 30.0;
    }

    const zoneName = insideNow
      ? 'Perumahan (Dalam Rumah)'
      : insideParkNow
      ? 'Skate Park'
      : city.getZoneName(activePos.x, activePos.z);

    hud.update(engine, player, bike, dayNight, zoneName, promptText);
    needsHud.update(needs, insideNow, cameraMode);
    trickHud.update(trickSnap, player.isRidingBike(), insideParkNow);
    dialogUi.update(
      aiSystem.getActiveDialogViewModel(),
      aiSystem.getActiveCount()
    );
    weatherSystem.update(dt, engine.scene, activePos);

    const deliveryRes = deliverySystem.update(dt, activePos);
    if (deliveryRes.completedReward) {
      economySystem.addMoney(deliveryRes.completedReward);
      audioManager.playTrickLand(true);
      needsHud.showToast(
        `Paket tiba di ${deliveryRes.completedLabel}! Upah +Rp ${deliveryRes.completedReward.toLocaleString('id-ID')}`
      );
      performSave(true);
    } else if (deliveryRes.failed) {
      audioManager.playCrash();
      needsHud.showToast('Waktu antar paket habis! Misi kurir gagal.');
    }

    const wantedRes = wantedSystem.update(dt, activePos, insideNow);
    if (wantedRes.busted) {
      const fine = economySystem.deductPenalty(ECONOMY_BALANCE.policeTicketFine);
      audioManager.playCrash();
      needsHud.triggerFade(500);
      if (player.isRidingBike()) player.dismountBike();
      player.teleportTo(PLAYER_BALANCE.spawnPosition, 0);
      needsHud.showToast(
        `Tertangkap Polisi! Denda tilang -Rp ${fine.toLocaleString('id-ID')}`
      );
    } else if (wantedRes.escaped) {
      needsHud.showToast('Berhasil lolos dari kejaran polisi!');
    }

    combatHud.update(combatSystem.getSnapshot(), player.isRidingBike());
    m9Hud.update({
      moneyFormatted: economySystem.formatRupiah(),
      weather: weatherSystem.getWeather(),
      wantedStars: wantedSystem.getStars(),
      mission: deliverySystem.getActiveMission(),
    });
    minimapHud.update({
      playerPos: { x: activePos.x, z: activePos.z },
      playerHeading: player.getHeading(),
      bikePos: { x: curBPos.x, z: curBPos.z },
      skateParkCenter,
      npcPositions: aiSystem.getActiveNpcs().map((n) => ({
        x: n.getPosition().x,
        z: n.getPosition().z,
        isHostile: n.getState() === 'fight',
      })),
      zoneName,
      deliveryTarget: deliverySystem.getActiveMission()
        ? {
            x: deliverySystem.getActiveMission()!.targetX,
            z: deliverySystem.getActiveMission()!.targetZ,
          }
        : null,
    });
    input.endFrame();
  });
}

bootstrap().catch((err) => {
  console.error('Gagal menjalankan Bike Life City:', err);
});


// === THIRD-PERSON CAMERA SCROLL ZOOM ===
let targetThirdPersonZoom = 1.0;
let currentThirdPersonZoom = 1.0;
let lastZoomFrameTime = 0;
const _camDir = new THREE.Vector3();
const _camFocus = new THREE.Vector3();
const _savedCamPos = new THREE.Vector3();
const _offsetVec = new THREE.Vector3();

function isWheelBlockedByMenu(): boolean {
  // Jika pointer lock aktif (sedang menggerakkan kamera), permainan pasti aktif
  if (document.pointerLockElement !== null) return false;

  // Cek apakah Menu Utama atau Menu Jeda benar-benar terbuka
  const pm = (window as unknown as { __bikeLifePauseMenu?: { isMenuShown?: () => boolean } })
    .__bikeLifePauseMenu;
  if (pm && pm.isMenuShown && pm.isMenuShown()) return true;

  const startBtn = Array.from(document.querySelectorAll('button')).find((b) =>
    (b.textContent || '').includes('Mulai Game')
  );
  if (startBtn) {
    const rect = startBtn.getBoundingClientRect();
    const st = window.getComputedStyle(startBtn);
    if (rect.width > 0 && rect.height > 0 && st.visibility !== 'hidden' && st.display !== 'none') {
      return true;
    }
  }

  return false;
}

const handleCameraWheel = (ev: WheelEvent): void => {
  if (isWheelBlockedByMenu()) return;
  if (ev.deltaY === 0) return;

  // Scroll ke atas (deltaY < 0) = memperbesar (mendekat); scroll ke bawah (deltaY > 0) = memperkecil (menjauh)
  const step = ev.deltaY > 0 ? 0.16 : -0.16;
  targetThirdPersonZoom = Math.min(2.6, Math.max(0.4, targetThirdPersonZoom + step));
};

window.addEventListener('wheel', handleCameraWheel, { capture: true, passive: true });
document.addEventListener('wheel', handleCameraWheel, { capture: true, passive: true });

const rendererProto = THREE.WebGLRenderer.prototype as unknown as {
  render: (scene: THREE.Object3D, camera: THREE.Camera) => void;
  __thirdPersonZoomPatched?: boolean;
};

if (!rendererProto.__thirdPersonZoomPatched) {
  rendererProto.__thirdPersonZoomPatched = true;
  const origWebGLRender = rendererProto.render;

  rendererProto.render = function (scene: THREE.Object3D, camera: THREE.Camera): void {
    const now = performance.now();
    if (now - lastZoomFrameTime > 4) {
      lastZoomFrameTime = now;
      currentThirdPersonZoom += (targetThirdPersonZoom - currentThirdPersonZoom) * 0.22;
    }

    const isMainPerspectiveScene =
      (camera as THREE.PerspectiveCamera).isPerspectiveCamera === true &&
      scene.children.length > 4 &&
      Math.abs(currentThirdPersonZoom - 1.0) >= 0.003;

    if (isMainPerspectiveScene) {
      _savedCamPos.copy(camera.position);

      // Kasus 1: Kamera terpasang pada rig/group karakter (offset lokal langsung dari titik pivot)
      if (camera.parent && camera.parent !== scene && _savedCamPos.lengthSq() > 0.5) {
        camera.position.multiplyScalar(currentThirdPersonZoom);
      } else {
        // Kasus 2: Kamera berada langsung di scene (koordinat dunia)
        const getFocus = (window as unknown as { __getCamFocusPos?: () => THREE.Vector3 | null })
          .__getCamFocusPos;
        const focusPos = getFocus ? getFocus() : null;

        if (focusPos) {
          _camFocus.copy(focusPos);
          _offsetVec.copy(_savedCamPos).sub(_camFocus);
          // Hanya skalakan jika jarak kamera > 0.7m dari kepala (bukan mode Orang Pertama)
          if (_offsetVec.lengthSq() > 0.5) {
            camera.position.copy(_camFocus).addScaledVector(_offsetVec, currentThirdPersonZoom);
          }
        } else {
          camera.getWorldDirection(_camDir);
          const baseDist = 4.6;
          _camFocus.copy(_savedCamPos).addScaledVector(_camDir, baseDist);
          camera.position.copy(_camFocus).addScaledVector(_camDir, -baseDist * currentThirdPersonZoom);
        }
      }

      camera.updateMatrixWorld();
      try {
        origWebGLRender.call(this, scene, camera);
      } finally {
        camera.position.copy(_savedCamPos);
        camera.updateMatrixWorld();
      }
      return;
    }

    origWebGLRender.call(this, scene, camera);
  };
}

// === MINIMALIST HUD LAYOUT CONTROLLER ===
function isInsideFullScreenMenu(el: HTMLElement): boolean {
  let curr: HTMLElement | null = el;
  while (curr && curr !== document.body) {
    const style = window.getComputedStyle(curr);
    const rect = curr.getBoundingClientRect();
    if (
      (style.position === 'fixed' || style.position === 'absolute') &&
      rect.width >= window.innerWidth * 0.85 &&
      rect.height >= window.innerHeight * 0.85 &&
      style.pointerEvents !== 'none'
    ) {
      return true;
    }
    curr = curr.parentElement;
  }
  return false;
}

function findOuterHudCard(startEl: HTMLElement): HTMLElement {
  let curr: HTMLElement = startEl;
  while (
    curr.parentElement &&
    curr.parentElement !== document.body &&
    curr.parentElement.id !== 'minimal-top-center-row' &&
    curr.parentElement.id !== 'minimal-top-left-row' &&
    curr.parentElement.id !== 'minimal-left-stack'
  ) {
    const parentRect = curr.parentElement.getBoundingClientRect();
    // Berhenti jika induknya sudah berupa kontainer besar
    if (parentRect.width > 240 || parentRect.height > 90) break;
    curr = curr.parentElement;
  }
  return curr;
}

function resetInlinePositioning(el: HTMLElement): void {
  el.style.position = 'static';
  el.style.left = 'auto';
  el.style.right = 'auto';
  el.style.top = 'auto';
  el.style.bottom = 'auto';
  el.style.transform = 'none';
  el.style.margin = '0';
}

function applyMinimalHudLayout(): void {
  const mainMenuVisible = Array.from(document.querySelectorAll('button')).some(
    (b) => (b.textContent || '').includes('Mulai Game') && b.offsetParent !== null
  );
  if (mainMenuVisible) return;

  // Sembunyikan pop-up kursor / instruksi awal
  document.querySelectorAll('div').forEach((node) => {
    const el = node as HTMLElement;
    if (isInsideFullScreenMenu(el)) return;
    const rect = el.getBoundingClientRect();
    if (rect.width > 650 || rect.height > 450) return;
    const txt = el.textContent || '';
    if (
      txt.includes('memunculkan kursor') ||
      txt.includes('Sepeda sudah terparkir di depan rumahmu')
    ) {
      el.style.display = 'none';
    }
  });

  // 1. Kontainer Kiri Atas (Jam/Zona + Kartu Atraksi di bawahnya)
  let leftStack = document.getElementById('minimal-left-stack');
  if (!leftStack) {
    leftStack = document.createElement('div');
    leftStack.id = 'minimal-left-stack';
    document.body.appendChild(leftStack);
  }

  let topLeftRow = document.getElementById('minimal-top-left-row');
  if (!topLeftRow) {
    topLeftRow = document.createElement('div');
    topLeftRow.id = 'minimal-top-left-row';
    leftStack.prepend(topLeftRow);
  }

  // 2. Kontainer Tengah Atas khusus Uang (Rp) & Cuaca
  let topCenterRow = document.getElementById('minimal-top-center-row');
  if (!topCenterRow) {
    topCenterRow = document.createElement('div');
    topCenterRow.id = 'minimal-top-center-row';
    document.body.appendChild(topCenterRow);
  }

  const allNodes = Array.from(document.querySelectorAll('div, span')) as HTMLElement[];

  for (const el of allNodes) {
    if (
      el.id === 'minimal-left-stack' ||
      el.id === 'minimal-top-left-row' ||
      el.id === 'minimal-top-center-row' ||
      isInsideFullScreenMenu(el)
    ) {
      continue;
    }

    if (el.querySelector('button') !== null) continue;
    const rawText = (el.textContent || '').trim();

    // A. Pindahkan Saldo (Rp ...) ke Tengah Atas
    if (el.children.length === 0 && /^Rps*[d.,]+$/i.test(rawText)) {
      const card = findOuterHudCard(el);
      card.classList.add('hud-compact-top-pill', 'hud-money-pill');
      resetInlinePositioning(card);
      card.querySelectorAll('div, span').forEach((child) => {
        const c = child as HTMLElement;
        if (c.children.length === 0 && (c.textContent || '').trim().toUpperCase() === 'SALDO') {
          c.style.display = 'none';
        }
      });
      if (card.parentElement !== topCenterRow) {
        topCenterRow.prepend(card);
      }
      continue;
    }

    // B. Pindahkan Cuaca (Cerah / Hujan) ke Tengah Atas di sebelah Saldo
    if (el.children.length === 0 && /^(Cerah|Hujan)(s*(Licin))?$/i.test(rawText)) {
      const card = findOuterHudCard(el);
      card.classList.add('hud-compact-top-pill', 'hud-weather-pill');
      resetInlinePositioning(card);
      card.querySelectorAll('div, span').forEach((child) => {
        const c = child as HTMLElement;
        const lbl = (c.textContent || '').trim().toUpperCase();
        if (c.children.length === 0 && (lbl === 'CUACA' || lbl === 'CUACA [U]')) {
          c.style.display = 'none';
        }
      });
      if (card.parentElement !== topCenterRow) {
        topCenterRow.appendChild(card);
      }
      continue;
    }

    if (el.tagName !== 'DIV') continue;

    // C. Kartu Info Waktu & Zona -> Kiri Atas
    if (
      (rawText.includes('Hari ') || rawText.includes('Hari ke-')) &&
      (rawText.includes('FPS:') ||
        rawText.includes('Posisi:') ||
        rawText.includes('Perumahan') ||
        rawText.includes('Kota') ||
        rawText.includes('Skate') ||
        rawText.includes('Kecepatan:')) &&
      el.children.length >= 2 &&
      el.children.length <= 8
    ) {
      el.classList.add('hud-compact-info-card');
      resetInlinePositioning(el);
      el.querySelectorAll('div, span').forEach((child) => {
        const c = child as HTMLElement;
        if (c.children.length > 0) return;
        const t = c.textContent || '';
        if (
          t.includes('BIKE LIFE CITY') ||
          t.includes('FPS:') ||
          t.includes('Status:') ||
          t.includes('Posisi:')
        ) {
          c.style.display = 'none';
        } else {
          if (t.includes('(Rumah Pemain)')) {
            c.textContent = t.replace(/s*(Rumah Pemain)/g, '');
          }
          c.classList.add('hud-inline-meta');
        }
      });
      if (el.parentElement !== topLeftRow) {
        topLeftRow.prepend(el);
      }
      continue;
    }

    // D. Kartu Atraksi (Skor & Best) -> Kunci di Sisi Kiri di bawah bar waktu/zona
    if (
      rawText.includes('Skor') &&
      rawText.includes('Best') &&
      !rawText.includes('Energi') &&
      el.children.length >= 2 &&
      el.children.length <= 5
    ) {
      el.classList.add('hud-left-trick-pill');
      resetInlinePositioning(el);
      el.querySelectorAll('div, span').forEach((child) => {
        const c = child as HTMLElement;
        if (c.children.length > 0) return;
        const t = (c.textContent || '').trim();
        if (t.includes('ATRAKSI') || t.includes('Skate Park') || t === '—' || t === '-') {
          c.style.display = 'none';
        }
      });
      if (el.parentElement !== leftStack) {
        leftStack.appendChild(el);
      }
      continue;
    }

    // E. Kartu Kebutuhan (Kanan Atas)
    if (rawText.includes('Energi') && rawText.includes('Kenyang') && rawText.includes('Hidrasi') && el.children.length >= 3) {
      el.classList.add('hud-compact-needs-card');
      el.querySelectorAll('div, span').forEach((child) => {
        const c = child as HTMLElement;
        if (c.children.length > 0) return;
        const t = c.textContent || '';
        if (
          t.includes('KEBUTUHAN') ||
          t.includes('Luar Ruangan') ||
          t.includes('Dalam Ruangan') ||
          t.includes('Kamera:')
        ) {
          c.style.display = 'none';
        }
      });
      continue;
    }

    // F. Kartu HP -> gabung ke kartu Kebutuhan
    if (rawText.includes('HP') && rawText.includes('/') && !rawText.includes('Energi') && el.children.length <= 5) {
      el.classList.add('hud-compact-combat-card');
      el.querySelectorAll('div, span, button').forEach((child) => {
        const c = child as HTMLElement;
        if (c.children.length > 0) return;
        const t = c.textContent || '';
        if (
          t.includes('PERTARUNGAN') ||
          t.includes('Siap Bertarung') ||
          t.includes('Combo') ||
          t.includes('Pukul')
        ) {
          c.style.display = 'none';
        }
      });
      const needsCard = document.querySelector('.hud-compact-needs-card');
      if (needsCard && el.parentElement !== needsCard) {
        needsCard.insertBefore(el, needsCard.firstChild);
      }
      continue;
    }

    // G. Pill NPC di pojok kanan bawah samping minimap
    if (rawText.startsWith('NPC:') && rawText.length <= 14) {
      el.classList.add('hud-corner-npc-pill');
    }
  }
}

let hudSyncQueued = false;
const hudObserver = new MutationObserver(() => {
  if (hudSyncQueued) return;
  hudSyncQueued = true;
  requestAnimationFrame(() => {
    hudSyncQueued = false;
    applyMinimalHudLayout();
  });
});
hudObserver.observe(document.body, { childList: true, subtree: true });

// === PAUSE MENU LANGSUNG SAAT ESC ===
type PauseMenuController = {
  openFromEsc?: () => void;
  isMenuShown?: () => boolean;
  show?: () => void;
  open?: () => void;
  toggle?: () => void;
};

let lastPauseTriggerAt = 0;

function triggerPauseMenu(): void {
  const now = performance.now();
  if (now - lastPauseTriggerAt < 180) return;

  const mainMenuVisible = Array.from(document.querySelectorAll('button')).some(
    (b) => (b.textContent || '').includes('Mulai Game') && b.offsetParent !== null
  );
  if (mainMenuVisible) return;

  const pm = (window as unknown as { __bikeLifePauseMenu?: PauseMenuController }).__bikeLifePauseMenu;
  if (!pm) return;
  if (pm.isMenuShown && pm.isMenuShown()) return;

  lastPauseTriggerAt = now;
  if (document.pointerLockElement) {
    document.exitPointerLock();
  }

  if (pm.openFromEsc) pm.openFromEsc();
  else if (pm.show) pm.show();
  else if (pm.open) pm.open();
  else if (pm.toggle) pm.toggle();
}

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === null) {
    triggerPauseMenu();
  }
});

window.addEventListener(
  'keydown',
  (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') {
      const pm = (window as unknown as { __bikeLifePauseMenu?: PauseMenuController }).__bikeLifePauseMenu;
      if (pm && (!pm.isMenuShown || !pm.isMenuShown())) {
        ev.preventDefault();
        triggerPauseMenu();
      }
    }
  },
  true
);

