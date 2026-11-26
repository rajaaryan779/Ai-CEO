"use client";

import { motion } from "@/components/motion";
import { Card } from "@/components/ui/card";

// Spring-based hover/tap lift, replacing the static `hover:shadow-md` class.
export const MotionCard = motion.create(Card);

export const cardHover = {
  whileHover: { y: -3, boxShadow: "0 0 0 1px rgb(220 38 38 / 0.45), 0 14px 30px -14px rgb(0 0 0 / 0.45)" },
  whileTap: { scale: 0.99 },
  transition: { type: "spring", stiffness: 500, damping: 30 } as const,
};
