import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export const MANUS_SPRING = {
  type: "spring" as const,
  stiffness: 430,
  damping: 36,
  mass: 0.85,
};

export const MANUS_EASE = [0.22, 1, 0.36, 1] as const;
