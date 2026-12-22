/**
 * The foot of a sheet (boards LogDetails, MarkSheet, PassSheet): what will
 * happen, and the button that does it, always in reach. It reaches past the
 * sheet's own padding to its edges — a sticky foot otherwise stops short of
 * them, and what's scrolling shows underneath.
 */
export const sheetFoot =
  "sticky bottom-[calc(-1*max(1.5rem,env(safe-area-inset-bottom)))] z-10 -mx-5 -mb-[max(1.5rem,env(safe-area-inset-bottom))] border-t border-line bg-overlay px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3";
