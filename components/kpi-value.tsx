"use client";

import { AnimatePresence, motion } from "@/components/motion";

// The old value springs out as the new one springs in, instead of a static
// fade/zoom-in that only ever plays for the value that happens to be there.
export function KpiValue({ text }: { text: string }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.div
        key={text}
        initial={{ opacity: 0, y: 6, scale: 0.92 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -6, scale: 0.92 }}
        transition={{ type: "spring", stiffness: 400, damping: 28 }}
        className="text-2xl font-semibold tracking-tight tabular-nums"
      >
        {text}
      </motion.div>
    </AnimatePresence>
  );
}
