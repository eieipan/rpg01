import Phaser from 'phaser';
import { GameAudio } from './audio';
import { OakridgeScene } from './scenes/OakridgeScene';
import { GearSlotId, KidId, MusicMode, ShopId, ShopItemId } from './types';
import { GameHud } from './ui/hud';

function boot(): void {
  const audio = new GameAudio();
  let sceneRef: OakridgeScene | null = null;

  const hud = new GameHud({
    onStartGame: () => sceneRef?.startGame(),
    onContinueSavedGame: () => {
      void sceneRef?.continueSavedGame();
    },
    onSelectLeadKid: (id: KidId) => sceneRef?.switchKid(id),
    onTogglePartyModal: (open: boolean) => sceneRef?.togglePartyModal(open),
    onToggleMute: () => audio.toggleMute(),
    onCycleMusicMode: () => sceneRef?.cycleMusicMode(),
    onInteract: () => sceneRef?.triggerInteract(),
    onAdvanceDialogue: () => sceneRef?.advanceDialogue(),
    onSkipCutscene: () => sceneRef?.skipCutscene(),
    onToggleQuestLog: () => sceneRef?.toggleQuestLog(),
    onUseSkill: (slot: 0 | 1) => sceneRef?.triggerSkill(slot),
    onUseHealItem: () => sceneRef?.triggerHealItem(),
    onUseBatteryPack: () => sceneRef?.triggerBatteryPack(),
    onDismissLevelUp: () => sceneRef?.dismissLevelUp(),
    onCloseShop: () => sceneRef?.closeShop(),
    onBuyShopItem: (itemId: ShopItemId) =>
      sceneRef ? sceneRef.buyShopItem(itemId) : false,
    onUseShopConsumable: (itemId: 'energy_bar' | 'cocoa_thermos') =>
      sceneRef ? sceneRef.useShopConsumable(itemId) : false,
    onUpgradeGear: (slotId: GearSlotId) =>
      sceneRef ? sceneRef.upgradeGear(slotId) : false,
    onCloseKiosk: () => sceneRef?.closeKiosk(),
    onSaveAtKiosk: () => {
      void sceneRef?.saveGameAtKiosk();
    },
    onLoadAtKiosk: () => {
      void sceneRef?.loadGameFromKiosk();
    },
    onCloseCredits: () => sceneRef?.closeCredits(),
  });

  const oakridgeScene = new OakridgeScene();
  sceneRef = oakridgeScene;

  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent: 'game-container',
    backgroundColor: '#3a6642',
    pixelArt: true,
    antialias: false,
    roundPixels: true,
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: window.innerWidth,
      height: window.innerHeight,
    },
    physics: {
      default: 'arcade',
      arcade: {
        gravity: { x: 0, y: 0 },
        debug: false,
      },
    },
    scene: [oakridgeScene],
  };

  const game = new Phaser.Game(config);
  game.scene.start('OakridgeScene', { audio, hud });

  // Handle WebGL context loss gracefully
  game.events.once(Phaser.Core.Events.READY, () => {
    const canvas = game.canvas;
    if (canvas) {
      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
      });
    }
  });

  // Expose deterministic handle for inspection & playtesting
  window.game = {
    get state() {
      return oakridgeScene.getStateSnapshot();
    },
    sim(seconds: number) {
      oakridgeScene.simStep(seconds);
    },
    pause() {
      game.scene.pause('OakridgeScene');
    },
    resume() {
      game.scene.resume('OakridgeScene');
    },
    startGame() {
      oakridgeScene.startGame();
    },
    switchKid(id: KidId) {
      oakridgeScene.switchKid(id);
    },
    togglePartyModal(force?: boolean) {
      oakridgeScene.togglePartyModal(force);
    },
    openShop(shopId: ShopId) {
      oakridgeScene.openShop(shopId);
    },
    closeShop() {
      oakridgeScene.closeShop();
    },
    buyShopItem(itemId: ShopItemId) {
      return oakridgeScene.buyShopItem(itemId);
    },
    useShopConsumable(itemId: 'energy_bar' | 'cocoa_thermos') {
      return oakridgeScene.useShopConsumable(itemId);
    },
    upgradeGear(slotId: GearSlotId) {
      return oakridgeScene.upgradeGear(slotId);
    },
    useSkill(slot: 0 | 1) {
      return oakridgeScene.triggerSkill(slot);
    },
    useHealItem() {
      return oakridgeScene.triggerHealItem();
    },
    useBatteryPack() {
      return oakridgeScene.triggerBatteryPack();
    },
    grantXp(amount: number) {
      return oakridgeScene.grantXp(amount);
    },
    dismissLevelUp() {
      oakridgeScene.dismissLevelUp();
    },
    advanceDialogue() {
      oakridgeScene.advanceDialogue();
    },
    skipCutscene() {
      oakridgeScene.skipCutscene();
    },
    interact() {
      oakridgeScene.triggerInteract();
    },
    toggleQuestLog(force?: boolean) {
      oakridgeScene.toggleQuestLog(force);
    },
    enterArcade() {
      oakridgeScene.enterArcade(true);
    },
    exitArcade() {
      oakridgeScene.exitArcade(true);
    },
    enterSubway() {
      oakridgeScene.enterSubway(true);
    },
    exitSubway() {
      oakridgeScene.exitSubway(true);
    },
    enterRooftop() {
      oakridgeScene.enterRooftop(true);
    },
    exitRooftop() {
      oakridgeScene.exitRooftop(true);
    },
    setMusicMode(mode: MusicMode) {
      oakridgeScene.setMusicMode(mode);
    },
    openKiosk(kioskId?: string) {
      oakridgeScene.openKioskById(kioskId);
    },
    closeKiosk() {
      oakridgeScene.closeKiosk();
    },
    saveGame() {
      return oakridgeScene.saveGameAtKiosk();
    },
    loadGame() {
      return oakridgeScene.loadGameFromKiosk();
    },
    triggerEpilogue() {
      oakridgeScene.triggerEpilogueNow();
    },
    closeCredits() {
      oakridgeScene.closeCredits();
    },
  };
}

if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(boot);
} else {
  window.addEventListener('DOMContentLoaded', boot);
}
