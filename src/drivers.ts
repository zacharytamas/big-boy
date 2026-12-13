// The cab animation and four exhaust beats per turn share the 68-inch drivers.
export const driverTurnsPerSecond = (mph: number) =>
  (mph * 0.44704) / (Math.PI * 68 * 0.0254);
