import { MARK_ARROW, MARK_ROUNDING, MARK_TURNS } from "@/lib/mark";

/** BloodTray's mark, in the colour of the text around it. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false">
      {MARK_TURNS.map((turn) => (
        <path
          key={turn}
          d={MARK_ARROW}
          transform={`rotate(${turn} 50 50)`}
          fill="currentColor"
          stroke="currentColor"
          strokeWidth={MARK_ROUNDING}
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}
