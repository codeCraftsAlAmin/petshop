import { Bird, Cat, Dog, PawPrint } from "lucide-react";
import Image from "next/image";
import type { PetType } from "@/lib/types";

const ICONS = { cat: Cat, dog: Dog, bird: Bird, all: PawPrint } as const;

/** Product photo from Cloudinary, or a friendly tile when no photo has been uploaded yet. */
export function ProductImage({
  src,
  alt,
  pet,
  sizes,
  priority = false,
  className = "",
}: {
  src: string | null;
  alt: string;
  pet: PetType;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  const Icon = ICONS[pet];
  if (!src) {
    return (
      <div
        className={`flex h-full w-full items-center justify-center bg-gradient-to-br from-aubergine-100 to-cream-200 text-aubergine-500 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Icon size={56} strokeWidth={1.4} aria-hidden />
      </div>
    );
  }
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      className={`object-cover ${className}`}
    />
  );
}
