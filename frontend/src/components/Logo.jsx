/**
 * Find Your Fashion brand mark — a tee with the marigold "find" dot,
 * matching the provided logo. Uses currentColor so it works on light
 * and dark bars alike.
 */
export default function LogoMark({ size = 24, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M8.6 3.2 C10 5.4 14 5.4 15.4 3.2 L19.4 4.7 L21.4 8.6 L18.4 10 L17.4 8.2 L17.4 21 L6.6 21 L6.6 8.2 L5.6 10 L2.6 8.6 L4.6 4.7 Z"
        fill="currentColor"
      />
      <circle cx="12" cy="13.8" r="3.4" fill="#e85d04" />
      <path
        d="M10.5 13.2 C10.5 12.1 11.3 11.3 12.4 11.2"
        stroke="#fff"
        strokeWidth="1.1"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}
