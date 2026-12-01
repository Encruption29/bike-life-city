import { ECONOMY_BALANCE } from '../config/m9Balance';

export class EconomySystem {
  private money: number;
  private bikeUpgradeLevel: number;
  private bikeColorHex: number;

  constructor(
    initialMoney = ECONOMY_BALANCE.initialMoney,
    bikeUpgradeLevel = 0,
    bikeColorHex = 0xdc2626
  ) {
    this.money = Math.max(0, Math.round(initialMoney));
    this.bikeUpgradeLevel = Math.max(
      0,
      Math.min(ECONOMY_BALANCE.maxBikeUpgradeLevel, bikeUpgradeLevel)
    );
    this.bikeColorHex = bikeColorHex;
  }

  public getMoney(): number {
    return this.money;
  }

  public formatRupiah(amount = this.money): string {
    return `Rp ${Math.max(0, Math.round(amount)).toLocaleString('id-ID')}`;
  }

  public canAfford(cost: number): boolean {
    return this.money >= cost;
  }

  public addMoney(amount: number): void {
    if (amount <= 0) return;
    this.money += Math.round(amount);
  }

  public spendMoney(cost: number): boolean {
    if (cost <= 0) return true;
    if (this.money < cost) return false;
    this.money -= Math.round(cost);
    return true;
  }

  public deductPenalty(amount: number): number {
    const actual = Math.min(this.money, Math.max(0, Math.round(amount)));
    this.money -= actual;
    return actual;
  }

  public getBikeUpgradeLevel(): number {
    return this.bikeUpgradeLevel;
  }

  public getNextUpgradeCost(): number | null {
    if (this.bikeUpgradeLevel >= ECONOMY_BALANCE.maxBikeUpgradeLevel) {
      return null;
    }
    return ECONOMY_BALANCE.bikeUpgradeBaseCost * (this.bikeUpgradeLevel + 1);
  }

  public purchaseBikeUpgrade(): boolean {
    const cost = this.getNextUpgradeCost();
    if (cost === null) return false;
    if (!this.spendMoney(cost)) return false;
    this.bikeUpgradeLevel++;
    return true;
  }

  public getBikeColorHex(): number {
    return this.bikeColorHex;
  }

  public setBikeColorHex(hex: number): void {
    this.bikeColorHex = hex;
  }

  public restoreState(data: {
    money?: number;
    bikeUpgradeLevel?: number;
    bikeColorHex?: number;
  }): void {
    if (typeof data.money === 'number') this.money = Math.max(0, data.money);
    if (typeof data.bikeUpgradeLevel === 'number') {
      this.bikeUpgradeLevel = Math.max(
        0,
        Math.min(ECONOMY_BALANCE.maxBikeUpgradeLevel, data.bikeUpgradeLevel)
      );
    }
    if (typeof data.bikeColorHex === 'number') {
      this.bikeColorHex = data.bikeColorHex;
    }
  }
}
