export interface BikeColorOption {
  id: string;
  name: string;
  hex: number;
  price: number;
}

export interface PlayerOutfitOption {
  id: string;
  name: string;
  shirtHex: number;
  pantsHex: number;
}

export const OUTFIT_CATALOG: PlayerOutfitOption[] = [
  { id: 'cream_casual', name: 'Krem Kasual', shirtHex: 0xd6cfc2, pantsHex: 0x334155 },
  { id: 'mint_street', name: 'Mint Hijau', shirtHex: 0x6ee7b7, pantsHex: 0x1e293b },
  { id: 'sky_rider', name: 'Biru Langit', shirtHex: 0x38bdf8, pantsHex: 0x1e3a8a },
  { id: 'crimson_bmx', name: 'Merah Marun', shirtHex: 0xbe123c, pantsHex: 0x18181b },
  { id: 'sunset_gold', name: 'Kuning Senja', shirtHex: 0xf59e0b, pantsHex: 0x292524 },
];

export const ECONOMY_BALANCE = {
  initialMoney: 50000,
  warungSnackPrice: 8000,
  minimarketComboPrice: 12000,
  minimarketEnergyRestore: 35,
  minimarketHungerRestore: 60,
  minimarketThirstRestore: 60,
  koHospitalPenalty: 5000,
  policeTicketFine: 10000,
  trickCashThreshold: 500,
  trickCashDivisor: 10,
  slowMoMinScore: 1500,
  slowMoDuration: 0.65,
  slowMoTimeScale: 0.32,
  maxBikeUpgradeLevel: 3,
  bikeUpgradeBaseCost: 25000,
  bikeUpgradeSpeedBonusPerLevel: 2.4,
};

export const BIKE_COLOR_CATALOG: BikeColorOption[] = [
  { id: 'red', name: 'Merah Balap', hex: 0xdc2626, price: 10000 },
  { id: 'blue', name: 'Biru Elektrik', hex: 0x2563eb, price: 10000 },
  { id: 'gold', name: 'Kuning BMX', hex: 0xfacc15, price: 12000 },
  { id: 'emerald', name: 'Hijau Neon', hex: 0x10b981, price: 12000 },
  { id: 'stealth', name: 'Hitam Stealth', hex: 0x1e293b, price: 15000 },
];

export const SHOP_LOCATIONS = {
  bikeShop: { x: -14.5, y: 0, z: -26, rotY: Math.PI / 2 },
  minimarket: { x: 14.5, y: 0, z: -26, rotY: -Math.PI / 2 },
  courierHub: { x: -14.5, y: 0, z: 24, rotY: Math.PI / 2 },
  interactRadius: 4.2,
};

export const DELIVERY_DESTINATIONS: Array<{
  id: string;
  label: string;
  x: number;
  z: number;
  reward: number;
  timeLimit: number;
}> = [
  { id: 'res_north', label: 'Perumahan Utara', x: -102, z: -86, reward: 22000, timeLimit: 80 },
  { id: 'park_gate', label: 'Gerbang Taman Kota', x: -104, z: -136, reward: 28000, timeLimit: 90 },
  { id: 'skate_drop', label: 'Kantin Skate Park', x: 106, z: -104, reward: 32000, timeLimit: 95 },
  { id: 'east_plaza', label: 'Kompleks Ruko Timur', x: 106, z: 42, reward: 20000, timeLimit: 75 },
  { id: 'south_res', label: 'Perumahan Selatan', x: -72, z: 104, reward: 24000, timeLimit: 80 },
  { id: 'downtown_south', label: 'Halte Pusat Selatan', x: 14, z: 96, reward: 18000, timeLimit: 70 },
];

export const WEATHER_BALANCE = {
  sunnyDurationSeconds: 150,
  rainDurationSeconds: 75,
  rainParticleCount: 850,
  rainSpeedMultiplier: 0.92,
  rainGripMultiplier: 0.78,
};

export const WANTED_BALANCE = {
  maxStars: 3,
  decaySecondsPerStar: 20,
  policeChaseSpeed: 5.8,
  arrestRadius: 1.85,
};
