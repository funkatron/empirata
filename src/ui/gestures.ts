import {ZOOM_STEP,clampTileSize} from './camera.js';

export type Point = {x: number; y: number};

export function pointerPairMidpoint(a: Point, b: Point): Point {
  return {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2};
}

export function pointerPairDistance(a: Point, b: Point, min = 1): number {
  return Math.max(min, Math.hypot(a.x - b.x, a.y - b.y));
}

export type WorldAnchor = {worldX: number; worldY: number};

export function pinchWorldAnchor(
  midX: number,
  midY: number,
  rectLeft: number,
  rectTop: number,
  cameraX: number,
  cameraY: number,
  tileSize: number,
): WorldAnchor {
  return {
    worldX: (midX - rectLeft + cameraX) / tileSize,
    worldY: (midY - rectTop + cameraY) / tileSize,
  };
}

export type PinchFrameInput = {
  worldX: number;
  worldY: number;
  startScale: number;
  startDistance: number;
  midX: number;
  midY: number;
  currentDistance: number;
  rectLeft: number;
  rectTop: number;
  viewW: number;
  viewH: number;
  worldW: number;
  worldH: number;
};

export function pinchFrame(input: PinchFrameInput): {tileSize: number; cameraX: number; cameraY: number} {
  const tileSize = clampTileSize(
    input.startScale * input.currentDistance / input.startDistance,
    input.viewW,
    input.viewH,
    input.worldW,
    input.worldH,
  );
  const cameraX = input.worldX * tileSize - (input.midX - input.rectLeft);
  const cameraY = input.worldY * tileSize - (input.midY - input.rectTop);
  return {tileSize, cameraX, cameraY};
}

export function panCamera(startCamX: number, startCamY: number, dx: number, dy: number): Point {
  return {x: startCamX - dx, y: startCamY - dy};
}

/** How far a press may slide, across plus down in CSS pixels, and still be a tap. A fingertip rolls as it lifts; a mouse or pen does not. */
const PAN_THRESHOLD = 6;
const FINGER_PAN_THRESHOLD = 14;

export function exceedsPanThreshold(dx: number, dy: number, pointerType = 'mouse'): boolean {
  return Math.abs(dx) + Math.abs(dy) > (pointerType === 'touch' ? FINGER_PAN_THRESHOLD : PAN_THRESHOLD);
}

export function shouldEmitTap(options: {
  cancelled: boolean;
  moved: boolean;
  suppressTap: boolean;
  endingPinch: boolean;
}): boolean {
  if (options.endingPinch || options.suppressTap) return false;
  return !options.cancelled && !options.moved;
}

export function shouldBeginPinch(touchCount: number): boolean {
  return touchCount === 2;
}

export function shouldSuppressMultiTouch(touchCount: number): boolean {
  return touchCount > 2;
}

/** Midpoint + distance for two touches in client space. */
export function pinchGestureSample(a: Point, b: Point): Point & {distance: number} {
  const mid = pointerPairMidpoint(a, b);
  const distance = pointerPairDistance(a, b);
  return {x: mid.x, y: mid.y, distance};
}

/** Client coords of pinch anchor given current camera (inverse of pinchWorldAnchor). */
export function anchoredClientPoint(
  worldX: number,
  worldY: number,
  tileSize: number,
  rectLeft: number,
  rectTop: number,
  cameraX: number,
  cameraY: number,
): Point {
  return {
    x: worldX * tileSize + rectLeft - cameraX,
    y: worldY * tileSize + rectTop - cameraY,
  };
}
/** Two fingers moving together drift apart slightly, so small changes do not zoom. */
export function exceedsZoomThreshold(startDistance: number, currentDistance: number): boolean {
  if (startDistance <= 0) return false;
  return Math.abs(currentDistance / startDistance - 1) > 0.08;
}

/** The parts of a wheel event that say how far to zoom. Browsers all send `wheelDeltaY`, but it is not in the standard. */
export type WheelScroll = {deltaY: number; deltaMode: number; ctrlKey: boolean; wheelDeltaY?: number};

/** What one notch of a mouse wheel measures in each unit a browser may report. */
const NOTCH_WHEEL_UNITS = 120;
const NOTCH_PIXELS = 100;
const NOTCH_LINES = 3;
const LINE_MODE = 1;
/** The most steps one event may zoom, so a flung wheel does not jump across the whole range. */
const MAX_WHEEL_STEPS = 4;
/** A pinch arrives as Ctrl plus small pixel distances. At or past this distance it is a real wheel with Ctrl held. */
const PINCH_MAX_PIXELS = 50;

/**
 * Zoom steps for one wheel event: positive zooms in. One mouse notch is one step. A trackpad sends many small
 * events, so each counts only for the distance it covers.
 */
export function wheelZoomSteps(scroll: WheelScroll): number {
  const {deltaY, deltaMode, ctrlKey, wheelDeltaY = 0} = scroll;
  if (deltaY === 0) return 0;
  const distance = Math.abs(deltaY);
  let steps: number;
  // Browsers send a trackpad pinch as deltaY = -100 * ln(spread), so this follows the fingers exactly.
  if (ctrlKey && deltaMode === 0 && distance < PINCH_MAX_PIXELS) steps = distance / 100 / Math.log(ZOOM_STEP);
  // Preferred over deltaY, which is only about 4 pixels for a slow mouse notch on a Mac. Its sign is opposite.
  else if (wheelDeltaY * deltaY < 0) steps = Math.abs(wheelDeltaY) / NOTCH_WHEEL_UNITS;
  else steps = distance / (deltaMode === LINE_MODE ? NOTCH_LINES : NOTCH_PIXELS);
  return -Math.sign(deltaY) * Math.min(MAX_WHEEL_STEPS, steps);
}
