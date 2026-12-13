// The cab animation and four exhaust beats per turn share the 68-inch drivers.
export function driverTurnsPerSecond(mph: number) {
  return (mph * 0.44704) / (Math.PI * 68 * 0.0254);
}
