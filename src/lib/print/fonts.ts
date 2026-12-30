/** Fonts licensed for print embedding. Files live in public/fonts/print and load on both sides. */
export const PRINT_FONTS = [
  { id: "archivo-black", name: "Archivo Black", file: "ArchivoBlack-Regular.ttf" },
  { id: "bebas", name: "Bebas Neue", file: "BebasNeue-Regular.ttf" },
  { id: "poppins-semibold", name: "Poppins SemiBold", file: "Poppins-SemiBold.ttf" },
  { id: "poppins", name: "Poppins", file: "Poppins-Regular.ttf" },
  { id: "dm-serif", name: "DM Serif Display", file: "DMSerifDisplay-Regular.ttf" },
  { id: "yellowtail", name: "Yellowtail script", file: "Yellowtail-Regular.ttf" },
  { id: "black-stencil", name: "Saira Stencil", file: "SairaStencilOne-Regular.ttf" },
  { id: "plex-mono", name: "Plex Mono", file: "IBMPlexMono-Medium.ttf" },
] as const;

export type FontId = (typeof PRINT_FONTS)[number]["id"];
export const isFont = (id: string): id is FontId => PRINT_FONTS.some((f) => f.id === id);
