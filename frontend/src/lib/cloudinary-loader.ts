// Cloudinary does the resizing and format conversion (WebP/AVIF) on its own CDN, so images never pass through
// this server. Only images from our own Cloudinary account are rewritten; anything else is returned untouched.
const MARKER = "/image/upload/";

export default function cloudinaryLoader({ src, width }: { src: string; width: number; quality?: number }): string {
  if (!src.startsWith("https://res.cloudinary.com/")) return src;
  const at = src.indexOf(MARKER);
  if (at === -1) return src;
  const head = src.slice(0, at + MARKER.length);
  const tail = src.slice(at + MARKER.length);
  return `${head}f_auto,q_auto,c_limit,w_${width}/${tail}`;
}
