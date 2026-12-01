export interface ControlBindings {
  moveForward: string;
  moveBackward: string;
  moveLeft: string;
  moveRight: string;
  sprint: string;
  jump: string;
  interact: string;
  summonBike: string;
  attack: string;
  pause: string;
  fastForwardTime: string;
  resetPosition: string;
  qualityLow: string;
  qualityMedium: string;
  qualityHigh: string;
}

export const DEFAULT_CONTROLS: ControlBindings = {
  moveForward: 'KeyW',
  moveBackward: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  sprint: 'ShiftLeft',
  jump: 'Space',
  interact: 'KeyE',
  summonBike: 'KeyB',
  attack: 'KeyF',
  pause: 'Escape',
  fastForwardTime: 'KeyT',
  resetPosition: 'KeyR',
  qualityLow: 'Digit1',
  qualityMedium: 'Digit2',
  qualityHigh: 'Digit3',
};

export const CAMERA_CONTROLS = {
  mouseSensitivity: 0.0024,
  invertY: false,
};

export const TRICK_CONTROLS = {
  backflip: 'ArrowUp',
  frontflip: 'ArrowDown',
  spinLeft: 'ArrowLeft',
  spinRight: 'ArrowRight',
  quickSpin360: 'KeyQ',
  superman: 'KeyZ',
  manual: 'KeyC',
  grind: 'KeyX',
  teleportSkatePark: 'KeyK',
};
