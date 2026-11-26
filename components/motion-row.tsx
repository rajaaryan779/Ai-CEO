"use client";

import { motion } from "@/components/motion";
import { TableRow } from "@/components/ui/table";

// Enter/exit animated table row — pairs with <AnimatePresence> so rows that
// fall off the (limit-20) query actually animate out instead of popping away.
export const MotionRow = motion.create(TableRow);

export const rowMotion = {
  initial: { opacity: 0, y: -6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0 },
  transition: { duration: 0.25 },
} as const;
