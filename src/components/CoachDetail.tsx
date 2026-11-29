interface Props {
  title: string;
  lines: string[];
}

/** Longer explanation of the current move, opened with the star button. */
export default function CoachDetail({ title, lines }: Props) {
  return (
    <section className="panel coach-detail" aria-label="Detailed explanation">
      <h2>{title}</h2>
      {lines.map((l, i) => (
        <p key={i}>{l}</p>
      ))}
    </section>
  );
}
