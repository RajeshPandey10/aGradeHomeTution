/** Kathmandu valley (Kathmandu, Lalitpur, Bhaktapur), as a box: [[south, west], [north, east]]. */
export const VALLEY_BOUNDS: [[number, number], [number, number]] = [
  [27.56, 85.2],
  [27.82, 85.53],
];

export const VALLEY_CENTER: [number, number] = [27.6915, 85.355];

export const inValley = (lat?: number | null, lng?: number | null) =>
  typeof lat === "number" &&
  typeof lng === "number" &&
  lat >= VALLEY_BOUNDS[0][0] &&
  lat <= VALLEY_BOUNDS[1][0] &&
  lng >= VALLEY_BOUNDS[0][1] &&
  lng <= VALLEY_BOUNDS[1][1];
