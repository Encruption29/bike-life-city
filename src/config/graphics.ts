export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface GraphicsPreset {
  label: string;
  pixelRatioCap: number;
  antialias: boolean;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  fogNear: number;
  fogFar: number;
}

export const GRAPHICS_PRESETS: Record<GraphicsQuality, GraphicsPreset> = {
  low: {
    label: 'Rendah (Hemat GPU)',
    pixelRatioCap: 1.0,
    antialias: false,
    shadowsEnabled: false,
    shadowMapSize: 512,
    fogNear: 65,
    fogFar: 180,
  },
  medium: {
    label: 'Sedang (Rekomendasi)',
    pixelRatioCap: 1.25,
    antialias: false,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    fogNear: 90,
    fogFar: 240,
  },
  high: {
    label: 'Tinggi',
    pixelRatioCap: 1.5,
    antialias: true,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    fogNear: 120,
    fogFar: 300,
  },
};

export const GRAPHICS_CONFIG = {
  defaultQuality: 'medium' as GraphicsQuality,
  autoDowngradeFpsThreshold: 40,
  skyDayHex: 0x7dd3fc,
  skySunsetHex: 0xfb923c,
  skyNightHex: 0x0f172a,
  fogDayHex: 0xbae6fd,
  fogSunsetHex: 0xfdba74,
  fogNightHex: 0x1e293b,
};
