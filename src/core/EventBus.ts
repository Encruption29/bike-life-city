type EventHandler<T = unknown> = (payload: T) => void;

export interface GameEvents {
  'graphics:changed': { quality: string; label: string };
  'player:jumped': { x: number; y: number; z: number };
  'player:landed': { x: number; y: number; z: number };
  'player:stoodUp': { x: number; y: number; z: number };
  'time:nightToggled': { isNight: boolean };
  'zone:changed': { zoneName: string };
  'bike:mounted': { x: number; y: number; z: number };
  'bike:dismounted': { x: number; y: number; z: number };
  'bike:fallen': { reason: string; speed: number };
  'bike:pickedUp': { x: number; y: number; z: number };
  'house:entered': { location: string };
  'house:exited': { location: string };
  'needs:updated': { energy: number; hunger: number; thirst: number };
  'player:ate': { hunger: number; energy: number };
  'player:drank': { thirst: number; energy: number };
  'player:slept': { hoursSlept: number; energy: number };
  'trick:performed': { name: string; points: number; multiplier: number };
  'trick:landed': {
    rating: 'Clean' | 'Sketchy';
    totalPoints: number;
    multiplier: number;
    tricks: string[];
  };
  'trick:crashed': { lostPoints: number; reason: string };
  'highscore:updated': { highScore: number };
  'npc:talkStarted': { npcId: string; npcName: string; archetype: string };
  'npc:talkEnded': { npcId: string };
  'npc:spawnStats': { activeCount: number; totalCount: number };
  'combat:playerAttacked': { comboStep: number; hitConnected: boolean };
  'combat:npcHit': {
    npcId: string;
    npcName: string;
    damage: number;
    comboStep: number;
    remainingHp: number;
  };
  'combat:npcKnockedOut': {
    npcId: string;
    npcName: string;
    source: 'punch' | 'bike';
  };
  'combat:playerDamaged': {
    attackerName: string;
    damage: number;
    remainingHp: number;
  };
  'combat:playerKnockedOut': { attackerName: string };
}

export class EventBus {
  private listeners: Map<string, Set<EventHandler>> = new Map();

  public on<K extends keyof GameEvents>(
    event: K,
    handler: EventHandler<GameEvents[K]>
  ): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(handler as EventHandler);
  }

  public off<K extends keyof GameEvents>(
    event: K,
    handler: EventHandler<GameEvents[K]>
  ): void {
    this.listeners.get(event)?.delete(handler as EventHandler);
  }

  public emit<K extends keyof GameEvents>(
    event: K,
    payload: GameEvents[K]
  ): void {
    this.listeners.get(event)?.forEach((handler) => handler(payload));
  }
}
