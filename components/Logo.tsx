export default function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="64" height="64" rx="14" fill="#0a0f0c" />
      <rect
        width="63"
        height="63"
        x="0.5"
        y="0.5"
        rx="13.5"
        stroke="#34d399"
        strokeOpacity="0.35"
      />
      <g stroke="#34d399" strokeWidth="3.2" strokeLinecap="round">
        <path d="M32 14c9 0 16 7.2 16 16.2 0 5.4-1.1 9.6-2.7 13.8" />
        <path d="M16.6 39.6C15.6 36.8 15 33.6 15 30.2 15 21.2 22 14 31 14" />
        <path d="M32 22.5c4.4 0 8 3.7 8 8.2 0 4.9-.9 8.7-2.3 12.4" />
        <path d="M24.2 40.9c-.5-3-.9-6.3-.9-9.7 0-4.5 3.2-8.2 7.2-8.2" />
        <path d="M31.8 30.6c.1 4.2-.5 8.1-1.7 11.9" />
      </g>
      <line
        x1="14"
        y1="52"
        x2="52"
        y2="12"
        stroke="#a3e635"
        strokeWidth="4.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
