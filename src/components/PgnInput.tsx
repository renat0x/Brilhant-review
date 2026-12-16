import { useState } from "react";
import { EXAMPLE_PGN } from "../lib/pgn";
import { DEFAULT_PROFILE, PROFILES } from "../lib/limits";
import type { AnalysisProfile, ProfileId } from "../lib/limits";

interface Props {
  initialText: string;
  error: string | null;
  notice: string | null;
  onAnalyze: (pgn: string, profile: AnalysisProfile) => void;
}

export default function PgnInput({ initialText, error, notice, onAnalyze }: Props) {
  const [text, setText] = useState(initialText);
  const [profileId, setProfileId] = useState<ProfileId>(DEFAULT_PROFILE.id);

  const profile = PROFILES.find((p) => p.id === profileId) ?? DEFAULT_PROFILE;

  return (
    <section className="panel pgn-input" aria-label="Load a game">
      <h2>Load a game</h2>
      <label htmlFor="pgn" className="field-label">
        Paste a game in PGN format
      </label>
      <textarea
        id="pgn"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={'[White "Player 1"]\n[Black "Player 2"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ...'}
        spellCheck={false}
        rows={10}
      />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notice && <p className="hint shared-notice">{notice}</p>}
      <p className="hint">{profile.note} The same game always gives the same result.</p>
      <div className="row">
        <select
          value={profileId}
          onChange={(e) => setProfileId(e.target.value as ProfileId)}
          aria-label="Analysis speed"
        >
          {PROFILES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label} (depth {p.depth})
            </option>
          ))}
        </select>
        <button type="button" className="primary" onClick={() => onAnalyze(text, profile)}>
          Analyze game
        </button>
      </div>
      <button type="button" className="link" onClick={() => setText(EXAMPLE_PGN)}>
        Try an example game
      </button>
    </section>
  );
}
