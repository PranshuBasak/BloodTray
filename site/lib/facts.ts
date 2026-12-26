import data from "@/content/facts.json";

/** What was measured or counted in the app. */
export type Facts = {
  openSeconds: number;
  idleCorePercent: number;
  memoryMb: [number, number];
  programMb: number;
  formats: number;
  voiceModelMb: number;
  measured: string;
  /** One photo, saved by the app's JPEG compression. */
  jpeg: { quality: number; before: number; after: number };
  /** The picture formats the converter writes. */
  pictureFormats: string[];
};

export const facts = data as Facts;
