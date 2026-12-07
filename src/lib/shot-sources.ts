// The screenshots in public/shots/<slug>/ are drawn for a wide screen (1360 to 1920 px); a phone shows them a
// quarter as wide. Next to each one scripts/shot-images.mjs writes a narrow WebP variant, which the <img> offers in
// its srcset (Shots.astro). This module is the one place that knows the name, so the script and the component
// agree. Free of Astro.

/** The narrow variant: a phone column at 2x, about a third of the bytes of the full file. */
export const SHOT_SMALL_WIDTH = 800;

/** `list.webp` -> `list-800.webp` (always WebP, whatever the original is). */
export function shotVariant(file: string): string {
  return `${file.replace(/\.[^.]+$/, '')}-${SHOT_SMALL_WIDTH}.webp`;
}

/** A file name that is itself a narrow variant (the script never makes a variant of a variant). */
export function isShotVariant(file: string): boolean {
  return file.endsWith(`-${SHOT_SMALL_WIDTH}.webp`);
}

/**
 * The srcset of one screenshot: the narrow variant and the full file, each with its width; `undefined` when the
 * picture is not wider than the variant or the variant is not there (the plain src is then the whole picture).
 * `url` turns a file name into the address to write; `has` says whether a file of that name is there.
 */
export function shotSrcset(
  file: string,
  width: number,
  url: (name: string) => string,
  has: (name: string) => boolean,
): string | undefined {
  const small = shotVariant(file);
  if (width <= SHOT_SMALL_WIDTH || !has(small)) return undefined;
  return `${url(small)} ${SHOT_SMALL_WIDTH}w, ${url(file)} ${width}w`;
}
