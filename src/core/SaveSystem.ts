import type { AudioSettings } from '../audio/AudioManager';

export interface SaveGameData {
  version: number;
  savedAt: string;
  zoneName: string;
  playerPos: { x: number; y: number; z: number };
  playerHeading: number;
  bikePos: { x: number; y: number; z: number };
  bikeHeading: number;
  needs: {
    energy: number;
    hunger: number;
    thirst: number;
  };
  day: number;
  hour: number;
  money?: number;
  bikeUpgradeLevel?: number;
  bikeColorHex?: number;
  outfitIndex?: number;
}

export interface GameSettingsData {
  quality: 'low' | 'medium' | 'high';
  audio: AudioSettings;
  mouseSensitivity: number;
}

const SAVE_STORAGE_KEY = 'bike_life_city_save_v1';
const SETTINGS_STORAGE_KEY = 'bike_life_city_settings_v1';

export class SaveSystem {
  public hasSave(): boolean {
    try {
      return localStorage.getItem(SAVE_STORAGE_KEY) !== null;
    } catch {
      return false;
    }
  }

  public loadSave(): SaveGameData | null {
    try {
      const raw = localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as SaveGameData;
      if (!parsed || typeof parsed !== 'object' || !parsed.playerPos) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  public writeSave(data: Omit<SaveGameData, 'version' | 'savedAt'>): boolean {
    try {
      const payload: SaveGameData = {
        version: 1,
        savedAt: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        ...data,
      };
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  public clearSave(): void {
    try {
      localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // Abaikan jika storage diblokir
    }
  }

  public loadSettings(): GameSettingsData {
    const defaults: GameSettingsData = {
      quality: 'high',
      audio: {
        masterVolume: 0.75,
        musicVolume: 0.45,
        sfxVolume: 0.8,
        muted: false,
      },
      mouseSensitivity: 1.0,
    };

    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as Partial<GameSettingsData>;
      return {
        quality: parsed.quality ?? defaults.quality,
        audio: { ...defaults.audio, ...(parsed.audio ?? {}) },
        mouseSensitivity: parsed.mouseSensitivity ?? defaults.mouseSensitivity,
      };
    } catch {
      return defaults;
    }
  }

  public saveSettings(settings: GameSettingsData): void {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Abaikan jika storage diblokir
    }
  }
}
