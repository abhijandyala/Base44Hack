import { clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Teach tailwind-merge the card-rule corner tokens (tailwind.config.js borderRadius:
// card / inner / thumb), so a caller's `rounded-card` replaces a component's default
// `rounded-full`/`rounded-xl` instead of both landing in the markup.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      radius: ["card", "inner", "thumb"],
    },
  },
});

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
