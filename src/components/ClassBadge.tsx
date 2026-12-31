import type { ReactNode } from "react";
import type { Classification } from "../lib/types";
import { CLASS_HINT, CLASS_LABEL, CLASS_SYMBOL } from "../lib/types";

/** Small icons drawn for this project (24 x 24 box). Classes without an icon use text. */
const ICONS: Partial<Record<Classification, ReactNode>> = {
  best: (
    <polygon points="12,3.6 14.7,9.3 20.9,10 16.2,14.1 17.6,20.2 12,17 6.4,20.2 7.8,14.1 3.1,10 9.3,9.3" />
  ),
  excellent: (
    <>
      <rect x="3.6" y="10.6" width="3.4" height="9.4" rx="0.8" />
      <path d="M8.4 10.6 11.4 4.4C12.8 4.2 13.9 5.3 13.6 6.7L12.9 9.6H18.2C19.4 9.6 20.3 10.7 20 11.9L18.7 18.1C18.5 19.1 17.7 19.8 16.7 19.8H8.4Z" />
    </>
  ),
  good: <path d="M5.4 12.8 9.6 17 18.6 7.4" className="icon-stroke" />,
  book: (
    <path
      d="M12 7.2C10 5.8 7.4 5.5 4.6 5.9V17.2C7.4 16.8 10 17.1 12 18.5 14 17.1 16.6 16.8 19.4 17.2V5.9C16.6 5.5 14 5.8 12 7.2ZM12 7.2V18.5"
      className="icon-stroke thin"
    />
  ),
  forced: <path d="M5 12H18.4M13.2 6.6 18.6 12 13.2 17.4" className="icon-stroke" />,
};

interface Props {
  type: Classification;
  size?: "sm" | "md";
  title?: string; // replaces the move-type hint (for example on area grades)
}

/** Round symbol that identifies a move classification. */
export default function ClassBadge({ type, size = "md", title }: Props) {
  const symbol = CLASS_SYMBOL[type];
  return (
    <span
      className={`badge badge-${type} badge-${size}`}
      title={title ?? `${CLASS_LABEL[type]}: ${CLASS_HINT[type]}`}
    >
      {symbol ?? (
        <svg viewBox="0 0 24 24" className="badge-icon" aria-hidden="true">
          {ICONS[type]}
        </svg>
      )}
    </span>
  );
}
