export type CameraViewMode = 'thirdPerson' | 'firstPerson';

export const PHYSICS_CONFIG = {
  gravity: -22.0,
  fixedTimeStep: 1 / 60,
  maxDeltaTime: 0.05,
};

export const PLAYER_BALANCE = {
  walkSpeed: 4.8,
  sprintSpeed: 8.4,
  groundAcceleration: 38.0,
  groundDeceleration: 30.0,
  airControlFactor: 0.35,
  jumpForce: 8.5,
  groundedBiasVelocity: -1.2,
  capsuleRadius: 0.34,
  capsuleHalfHeight: 0.52,
  characterOffset: 0.04,
  maxSlopeClimbAngleDeg: 45,
  minSlopeSlideAngleDeg: 30,
  autoStepMaxHeight: 0.42,
  autoStepMinWidth: 0.12,
  snapToGroundDistance: 0.35,
  spawnPosition: { x: -158, y: 1.5, z: 147 },
};

export const BIKE_BALANCE = {
  spawnPosition: { x: -155, y: 0.75, z: 151 },
  interactDistance: 2.8,
  colliderRadius: 0.42,
  colliderHalfHeight: 0.28,
  characterOffset: 0.04,
  autoStepMaxHeight: 0.42,
  autoStepMinWidth: 0.08,
  snapToGroundDistance: 0.38,
  maxSlopeClimbAngleDeg: 62,
  minSlopeSlideAngleDeg: 25,

  // Kecepatan dengan Batas Maksimal (Hard Cap)
  maxSpeed: 10.55,         // ~38 km/h (kayuh normal)
  boostMaxSpeed: 15.0,     // ~54 km/h (kayuh sprint / Shift)
  absoluteMaxSpeed: 16.67, // 60 km/h (batas mutlak maksimal)
  reverseMaxSpeed: 2.8,    // ~10 km/h (mundur)
  pedalAcceleration: 7.5,
  boostAcceleration: 11.5,
  brakeDeceleration: 18.0,
  rollingFriction: 2.2,
  airDrag: 0.1,
  slopeGravityFactor: 10.0,

  // Kemudi, Kemiringan (Lean) & Batas Jatuh
  steerSpeedLow: 2.3,
  steerSpeedHigh: 1.25,
  normalTurnMaxLeanDeg: 20,
  lowSpeedMaxLeanDeg: 30,
  fallLeanThresholdDeg: 25,
  lowSpeedFallThreshold: 1.8,
  leanSmoothness: 8.5,
  handlebarMaxTurnRad: 0.42,
  lowSpeedWobbleThreshold: 1.5,
  lowSpeedWobbleAmount: 0.03,

  // Deteksi Tabrakan & Serempet
  frontalCrashSpeedThreshold: 5.5,
  grazeCrashSpeedThreshold: 5.0,
  frontalRayDistance: 0.42,
  grazeRayDistance: 0.34,

  // Bunny Hop & Ramp Launch
  minHopForce: 6.2,
  maxHopForce: 10.4,
  maxHopChargeSeconds: 0.5,
  rampLaunchBoostFactor: 0.68,

  // Rem Skid & Roda
  skidSpeedThreshold: 7.5,
  maxSkidMarks: 90,
  wheelRadius: 0.38,

  // Kamera saat bersepeda
  cameraDistance: 5.0,
  cameraTargetHeight: 1.32,
  cameraFovBase: 65,
  cameraFovBoost: 76,
};

export const CAMERA_BALANCE = {
  followDistance: 5.5,
  targetHeightOffset: 1.15,
  firstPersonEyeOffset: 0.56,
  minPitchRad: -0.18,
  maxPitchRad: 1.05,
  firstPersonMinPitchRad: -1.15,
  firstPersonMaxPitchRad: 1.15,
  initialYawRad: 0,
  initialPitchRad: 0.28,
  followSmoothness: 14.0,
  minGroundClearance: 0.45,
  collisionMargin: 0.34,
};

export const TIME_BALANCE = {
  dayDurationSeconds: 720,
  startHour: 8.0,
  startDay: 1,
  fastForwardMultiplier: 45,
  nightStartHour: 18.5,
  nightEndHour: 5.5,
  sunOrbitRadius: 110,
};

export const CITY_BALANCE = {
  size: 600,
  roadWidth: 12,
  sidewalkWidth: 3,
  sidewalkHeight: 0.18,
  boundaryHeight: 8,
  lampSpacing: 36,
};

export const NEEDS_BALANCE = {
  initialEnergy: 85,
  initialHunger: 80,
  initialThirst: 80,
  passiveEnergyDrainPerHour: 3.2,
  passiveHungerDrainPerHour: 4.5,
  passiveThirstDrainPerHour: 6.0,
  walkEnergyDrainPerSec: 0.12,
  sprintEnergyDrainPerSec: 0.48,
  bikePedalEnergyDrainPerSec: 0.28,
  bikeBoostEnergyDrainPerSec: 0.72,
  activeHungerDrainPerSec: 0.14,
  activeThirstDrainPerSec: 0.22,
  eatHungerRestore: 45,
  eatEnergyRestore: 8,
  drinkThirstRestore: 55,
  drinkEnergyRestore: 5,
  sleepHours: 7,
  sleepEnergyRestore: 100,
  sleepHungerCost: 14,
  sleepThirstCost: 18,
  lowWarningThreshold: 25,
};

export const HOUSE_BALANCE = {
  exteriorDoorPos: { x: -162.1, y: 0.2, z: 147.0 },
  exteriorExitSpawn: { x: -160.2, y: 1.35, z: 147.0 },
  interiorOrigin: { x: -450, y: 30, z: -450 },
  interactRadius: 2.2,
};

export const TRICK_BALANCE = {
  storageKey: 'bike_life_city_high_score_v1',
  baseScores: {
    backflip: 350,
    frontflip: 380,
    barspin: 220,
    tailwhip: 260,
    spin360: 420,
    superman: 300,
    manualPerSec: 140,
    grindPerSec: 210,
  },
  flipSpeedRadPerSec: 6.6,
  spinSpeedRadPerSec: 6.8,
  barspinSpeedRadPerSec: 11.5,
  spinComboWindowSec: 0.45,
  cleanLandingMaxDeg: 24,
  sketchyLandingMaxDeg: 48,
  sketchyMultiplierPenalty: 0.75,
  railSnapRadiusHorizontal: 1.35,
  railSnapRadiusVertical: 1.15,
  railExitHopForce: 6.4,
  manualPitchRad: -0.38,
  manualEnergyDrainPerSec: 0.35,
  airTrickEnergyCost: 1.8,
};

export const NPC_BALANCE = {
  totalPopulation: 40,
  minActiveTarget: 24,
  maxActiveTarget: 36,
  spawnRadius: 145,
  despawnRadius: 175,
  walkSpeed: 1.85,
  rideSpeed: 5.4,
  fleeSpeed: 5.8,
  interactDistance: 2.8,
  avoidanceRadius: 1.35,
  waypointReachRadius: 1.4,
  minIdleSeconds: 2.5,
  maxIdleSeconds: 6.5,
  maxHp: 100,
  warungPosition: { x: 13.5, y: 0, z: 24 },
  vendorSnackHungerRestore: 18,
  vendorSnackThirstRestore: 22,
};

export const COMBAT_BALANCE = {
  playerMaxHp: 100,
  playerHpRegenPerSec: 2.6,
  regenDelaySec: 4.5,
  punchRange: 2.25,
  punchConeCos: 0.3,
  comboResetWindowSec: 1.1,
  hit1Damage: 22,
  hit1Cooldown: 0.32,
  hit2Damage: 30,
  hit2Cooldown: 0.36,
  hit3Damage: 48,
  hit3Cooldown: 0.54,
  npcChaseSpeed: 3.45,
  npcAttackRange: 1.65,
  npcAttackCooldown: 1.25,
  npcAttackDamage: 12,
  npcGiveUpDistance: 28.0,
  npcKnockedOutDurationSec: 6.0,
  playerKnockedOutDurationSec: 4.0,
  bystanderAlertRadius: 15.0,
};
