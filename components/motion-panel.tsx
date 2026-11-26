"use client";

import { motion } from "@/components/motion";

// TabsContent unmounts on switch, so a fresh instance (and this animation)
// mounts every time a tab becomes active — no key/AnimatePresence needed.
export function MotionPanel({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      {children}
    </motion.div>
  );
}
