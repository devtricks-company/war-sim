/** Web Mercator tile maths (the tile scheme of web maps such as OpenStreetMap). */
export function lonToX(lon: number, z: number): number {
  return ((lon + 180) / 360) * 2 ** z;
}
export function latToY(lat: number, z: number): number {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * 2 ** z;
}
export function xToLon(x: number, z: number): number {
  return (x / 2 ** z) * 360 - 180;
}
export function yToLat(y: number, z: number): number {
  return (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;
}
