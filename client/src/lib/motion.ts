import { Variants, Transition } from 'framer-motion';

// Animation Timing & Easing Tokens (Step 3)
export const duration = {
  fast: 0.15,
  base: 0.25,
  slow: 0.45,
};

export const easeOutCubic: [number, number, number, number] = [0.22, 1, 0.36, 1]; // cubic-bezier(.22, 1, .36, 1)

export const transitions = {
  spring: {
    type: 'spring',
    stiffness: 380,
    damping: 30,
  } as Transition,
  gentleSpring: {
    type: 'spring',
    stiffness: 280,
    damping: 26,
  } as Transition,
  bouncySpring: {
    type: 'spring',
    stiffness: 420,
    damping: 22,
  } as Transition,
  smooth: {
    duration: duration.base,
    ease: easeOutCubic,
  } as Transition,
  slowSmooth: {
    duration: duration.slow,
    ease: easeOutCubic,
  } as Transition,
  fast: {
    duration: duration.fast,
    ease: easeOutCubic,
  } as Transition,
};

// Page transition: opacity 0 -> 1 and y 12 -> 0, 300ms; exit 150ms
export const pageVariants: Variants = {
  initial: {
    opacity: 0,
    y: 12,
  },
  animate: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.3,
      ease: easeOutCubic,
    },
  },
  exit: {
    opacity: 0,
    y: -8,
    transition: {
      duration: duration.fast,
      ease: 'easeIn',
    },
  },
};

// Scroll reveal: opacity + y 16, staggered children (60ms), viewport once
export const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: (staggerDelay = 0.06) => ({
    opacity: 1,
    transition: {
      staggerChildren: staggerDelay,
      delayChildren: 0.04,
    },
  }),
};

export const fadeInUp: Variants = {
  hidden: {
    opacity: 0,
    y: 16,
  },
  visible: {
    opacity: 1,
    y: 0,
    transition: transitions.smooth,
  },
};

// Button interaction presets: hover y -1 and shadow-2, active scale .97
export const buttonMotion = {
  whileHover: { y: -1, transition: { duration: duration.fast } },
  whileTap: { scale: 0.97, transition: { duration: 0.1 } },
};

// Card hover: hover y -4
export const cardHoverMotion = {
  whileHover: {
    y: -4,
    transition: transitions.gentleSpring,
  },
  whileTap: {
    scale: 0.99,
  },
};

// Chip selection spring-pop: scale 1 -> 1.06 -> 1
export const chipSelectMotion: Variants = {
  unselected: {
    scale: 1,
  },
  selected: {
    scale: [1, 1.06, 1],
    transition: transitions.bouncySpring,
  },
};

// Passport Stamp Animation on completed steps: scale 1.6 -> 1, rotate -12deg -> 0, opacity 0 -> 1
export const passportStampVariants: Variants = {
  initial: {
    opacity: 0,
    scale: 1.6,
    rotate: -12,
  },
  stamped: {
    opacity: 1,
    scale: 1,
    rotate: 0,
    transition: {
      type: 'spring',
      stiffness: 450,
      damping: 24,
      mass: 0.8,
    },
  },
};

// Stepper directional slide: x +/- 24
export const stepDirectionVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 24 : -24,
    opacity: 0,
  }),
  center: {
    zIndex: 1,
    x: 0,
    opacity: 1,
    transition: transitions.smooth,
  },
  exit: (direction: number) => ({
    zIndex: 0,
    x: direction < 0 ? 24 : -24,
    opacity: 0,
    transition: { duration: duration.fast },
  }),
};

// Boarding Pass Plan Card Motion & hover
export const boardingPassVariants: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: (i: number = 0) => ({
    opacity: 1,
    y: 0,
    transition: {
      delay: i * 0.08,
      duration: duration.base,
      ease: easeOutCubic,
    },
  }),
};

// Route line drawing
export const routeLineDrawVariants: Variants = {
  hidden: { pathLength: 0, opacity: 0 },
  visible: {
    pathLength: 1,
    opacity: 1,
    transition: {
      duration: 0.8,
      ease: easeOutCubic,
    },
  },
};

// Must-See star-burst micro-interaction
export const starBurstVariants: Variants = {
  inactive: { scale: 1, rotate: 0 },
  active: {
    scale: [1, 1.35, 0.9, 1.15, 1],
    rotate: [0, -15, 15, -5, 0],
    transition: { duration: 0.45, ease: 'easeInOut' },
  },
};

// Validation shake
export const shakeAnimation = {
  x: [0, -8, 8, -6, 6, -3, 3, 0],
  transition: { duration: 0.4 },
};

// Modal & Dialog backdrop and content
export const modalOverlayVariants: Variants = {
  closed: { opacity: 0 },
  open: { opacity: 1, transition: { duration: duration.fast } },
};

export const modalContentVariants: Variants = {
  closed: { opacity: 0, scale: 0.95, y: 12 },
  open: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: transitions.spring,
  },
};

// Mobile Drawer slide from bottom
export const drawerVariants: Variants = {
  closed: { y: '100%', opacity: 0.5 },
  open: {
    y: 0,
    opacity: 1,
    transition: transitions.smooth,
  },
};

// Theme toggle rotate 300ms
export const themeToggleRotate: Variants = {
  initial: { rotate: 0, scale: 0.8, opacity: 0 },
  animate: { rotate: 360, scale: 1, opacity: 1, transition: { duration: 0.3, ease: easeOutCubic } },
  exit: { rotate: -180, scale: 0.8, opacity: 0, transition: { duration: 0.2 } },
};
