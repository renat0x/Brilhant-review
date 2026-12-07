/** Coach Ollie: a friendly owl, drawn for this project. */
export default function CoachAvatar({ size = 44 }: { size?: number }) {
  return (
    <svg
      className="coach-avatar"
      viewBox="0 0 48 48"
      width={size}
      height={size}
      role="img"
      aria-label="Coach Ollie, an owl"
    >
      <circle cx="24" cy="24" r="24" fill="#3f6b57" />
      {/* ear tufts */}
      <path d="M11 13 15.5 21 8.5 21Z" fill="#8a6a46" />
      <path d="M37 13 39.5 21 32.5 21Z" fill="#8a6a46" transform="translate(-2 0)" />
      {/* body */}
      <ellipse cx="24" cy="29" rx="14" ry="15" fill="#a9825a" />
      <ellipse cx="24" cy="33" rx="8.5" ry="10" fill="#e7d4b4" />
      <path
        d="M19 31q2 2 4 0M25 31q2 2 4 0M22 37q2 2 4 0"
        fill="none"
        stroke="#a9825a"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      {/* face */}
      <circle cx="17.5" cy="22" r="6.2" fill="#f6efe2" />
      <circle cx="30.5" cy="22" r="6.2" fill="#f6efe2" />
      <circle cx="18" cy="22.4" r="3" fill="#2a2520" />
      <circle cx="30" cy="22.4" r="3" fill="#2a2520" />
      <circle cx="19" cy="21.2" r="1" fill="#fff" />
      <circle cx="31" cy="21.2" r="1" fill="#fff" />
      <path d="M24 25.5 21.8 29 26.2 29Z" fill="#e8a33d" />
      {/* tiny pawn on the head */}
      <circle cx="24" cy="9.6" r="2" fill="#f6efe2" />
      <path d="M22.2 15 25.8 15 25 11.6 23 11.6Z" fill="#f6efe2" />
    </svg>
  );
}
