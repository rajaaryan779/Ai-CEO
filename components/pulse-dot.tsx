"use client";

import { motion } from "@/components/motion";

// Replaces Tailwind's animate-pulse with a spring-ish loop; MotionConfig in
// the root layout already turns this off for prefers-reduced-motion users.
export function PulseDot({ className }: { className?: string }) {
  return (
    <motion.span
      className={className}
      aria-hidden
      animate={{ scale: [1, 1.4, 1], opacity: [1, 0.5, 1] }}
      transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
    />
  );
}
