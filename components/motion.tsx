"use client";

// Framer Motion ships without a "use client" directive, so this is the one
// client boundary every other component imports motion primitives through
// (Next.js app-router requirement, not a design choice).
export { motion, AnimatePresence, MotionConfig } from "motion/react";
