/** Server-side public release gate. Admin access remains independently protected. */
export const isRunwayEnabled = (): boolean =>
  process.env.RUNWAY_ENABLED === "true";

export const areLookbookPresetsEnabled = (): boolean =>
  process.env.LOOKBOOK_PRESETS_ENABLED === "true";
