/**
 * Motion helpers shared by the core pages. All of them degrade to a static,
 * fully-legible final state under `prefers-reduced-motion` and none of them
 * gate interaction on an animation completing.
 */
export { Reveal } from "./Reveal";
export type { RevealProps } from "./Reveal";

export { RollingMoney } from "./RollingMoney";
export { useCountUp } from "./useCountUp";
