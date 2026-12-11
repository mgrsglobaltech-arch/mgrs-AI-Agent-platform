import realEstate from "../../../presets/real-estate.json";
import clinic from "../../../presets/clinic.json";
import hiring from "../../../presets/hiring.json";

export const PRESETS = {
  "real-estate": { name: "Real estate", spec: realEstate },
  clinic: { name: "Clinic / healthcare", spec: clinic },
  hiring: { name: "Hiring / recruitment", spec: hiring },
} as const;

export type PresetId = keyof typeof PRESETS;
