export const firstName = (name: string | null | undefined) => (name ?? "Someone").split(" ")[0];
/** A warm, distinct hue per person, picked when they join. */
const HUES = [12, 32, 148, 172, 200, 222, 262, 292, 330, 350];
export const pickHue = () => HUES[Math.floor(Math.random() * HUES.length)];
