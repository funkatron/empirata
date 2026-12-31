/** Viewport tile scale helpers (pure math for tests and map camera). */

export function fitTileSize(
  viewWidth: number,
  viewHeight: number,
  worldWidth: number,
  worldHeight: number,
): number {
  if (worldWidth <= 0 || worldHeight <= 0) return 1;
  return Math.min(viewWidth / worldWidth, viewHeight / worldHeight);
}

/** Largest tile size: scales with viewport; 45px minimum keeps small-phone usability. */
export function maxTileSize(viewWidth: number, viewHeight: number): number {
  const side = Math.min(viewWidth, viewHeight);
  return Math.max(45, side * 0.85);
}

/** Room kept on every side of the map at the smallest scale, so the chart frame shows all the way round. */
export function frameMargin(viewWidth: number, viewHeight: number): number {
  return Math.max(36, Math.min(64, Math.min(viewWidth, viewHeight) * 0.1));
}

/** Smallest tile size: one step out from Fit, where the whole map sits inside the chart frame. */
export function minTileSize(
  viewWidth: number,
  viewHeight: number,
  worldWidth: number,
  worldHeight: number,
): number {
  const margin = frameMargin(viewWidth, viewHeight) * 2;
  const fit = fitTileSize(viewWidth, viewHeight, worldWidth, worldHeight);
  if (viewWidth <= margin * 2 || viewHeight <= margin * 2) return fit;
  return fitTileSize(viewWidth - margin, viewHeight - margin, worldWidth, worldHeight);
}

export function clampTileSize(
  tileSize: number,
  viewWidth: number,
  viewHeight: number,
  worldWidth: number,
  worldHeight: number,
): number {
  const min = minTileSize(viewWidth, viewHeight, worldWidth, worldHeight);
  const max = maxTileSize(viewWidth, viewHeight);
  return Math.max(min, Math.min(max, tileSize));
}

/** Tiles too small for precise unit/city selection (overview / fit-world scale). */
export function isOverviewTileScale(
  tileSize: number,
  viewWidth: number,
  viewHeight: number,
  worldWidth: number,
  worldHeight: number,
  minReadable = 16,
): boolean {
  const fit = fitTileSize(viewWidth, viewHeight, worldWidth, worldHeight);
  if (tileSize < minReadable) return true;
  return tileSize <= fit * 1.05;
}

/** Target scale after overview tap — zoom toward a readable cell without jumping to max. */
export function zoomInForMapTap(
  tileSize: number,
  viewWidth: number,
  viewHeight: number,
  worldWidth: number,
  worldHeight: number,
): number {
  const fit = fitTileSize(viewWidth, viewHeight, worldWidth, worldHeight);
  const target = Math.max(tileSize * 2.5, fit * 2.2, 22);
  return clampTileSize(target, viewWidth, viewHeight, worldWidth, worldHeight);
}

/**
 * Keep the camera on the world along one axis. `camera` is the world pixel at the view's left or top edge.
 * A world wider than the view is held inside it. A narrower one is centred, which makes the camera negative:
 * the empty bands on either side are equal, and the chart frame is drawn in them.
 */
export function clampCameraAxis(camera:number,worldPixels:number,viewPixels:number):number {
  if(worldPixels<=viewPixels)return (worldPixels-viewPixels)/2;
  return Math.max(0,Math.min(camera,worldPixels-viewPixels));
}

/** How much one zoom step changes the scale: about 2 px at the starting tile size of 30. */
export const ZOOM_STEP=1.07;

/** The tile size after a number of zoom steps, which may be a fraction; negative steps zoom out. Each step is the same share of the scale, so zoom feels even near and far. */
export function zoomedTileSize(tileSize:number,steps:number):number {
  return tileSize*ZOOM_STEP**steps;
}

/** The camera along one axis after a change of scale that keeps the world point under `anchor`, in view pixels, in place. */
export function zoomCameraAxis(camera:number,anchor:number,oldTileSize:number,newTileSize:number):number {
  return (camera+anchor)*(newTileSize/oldTileSize)-anchor;
}

/** A rectangle of squares on the map. */
export type TileRect = {left: number; top: number; width: number; height: number};

/**
 * Scale and camera that show one part of the map as large as it fits, centred. Used by Fit on a Tiny map, whose
 * land lies in a small area of the full grid. The scale never goes past the largest zoom.
 */
export function fitRegion(
  viewWidth: number,
  viewHeight: number,
  region: TileRect,
): {tileSize: number; cameraX: number; cameraY: number} {
  const tileSize = Math.min(maxTileSize(viewWidth, viewHeight), fitTileSize(viewWidth, viewHeight, region.width, region.height));
  return {
    tileSize,
    cameraX: (region.left + region.width / 2) * tileSize - viewWidth / 2,
    cameraY: (region.top + region.height / 2) * tileSize - viewHeight / 2,
  };
}
