import { motion } from 'framer-motion';

export function OrderSuccessLottie({ size = 84 }: { size?: number }) {
  return (
    <div style={{ width: size, height: size, margin: '0 auto' }} aria-hidden="true">
      <svg viewBox="0 0 80 80" width={size} height={size} fill="none">
        <motion.circle
          cx="40"
          cy="40"
          r="34"
          fill="#ecfdf5"
          stroke="#0d6f6f"
          strokeWidth="3.5"
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 20 }}
        />
        <motion.path
          d="M25 41.5L35 51.5L55.5 30.5"
          stroke="#0d6f6f"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.42, delay: 0.15, ease: 'easeOut' }}
        />
      </svg>
    </div>
  );
}

export function CookingPulseLottie({ size = 28 }: { size?: number }) {
  return (
    <div style={{ width: size, height: size, flexShrink: 0 }} aria-hidden="true">
      <svg viewBox="0 0 36 36" width={size} height={size} fill="none">
        <motion.path
          d="M12 14C12 11.5 14 10.5 14 8"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          animate={{ y: [0, -2.5, 0], opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.path
          d="M18 13C18 10 20 9 20 6.5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          animate={{ y: [0, -3, 0], opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 1.6, delay: 0.3, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.path
          d="M24 14C24 11.5 26 10.5 26 8"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          animate={{ y: [0, -2.5, 0], opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 1.6, delay: 0.6, repeat: Infinity, ease: 'easeInOut' }}
        />
        <path
          d="M7 19H29C29 25.075 24.075 30 18 30C11.925 30 7 25.075 7 19Z"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
