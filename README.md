# BRILLHANT REVIEW

A Chess.com-style game analyzer that runs entirely in the browser (React + Vite + TypeScript, plain CSS).
No backend, no database. Stockfish runs in a Web Worker.

## Run

```
npm install
npm run dev        # http://localhost:5173
npm run build      # static build in dist/
npm test           # Vitest
npm run lint
npm run format
```

## Publish on GitHub Pages

This project builds a static site and can be published through the `gh-pages` package.
The application has no backend: the PGN and Stockfish analysis remain in the visitor's browser.

1. Create a GitHub repository and push this project to its default branch.
2. Run the following command from the project folder:

   ```bash
   npm run deploy
   ```

3. On GitHub, open **Settings → Pages** and select the `gh-pages` branch as the deployment source.

The Vite base path is relative, so the built site works at a GitHub Pages project URL such as
`https://username.github.io/repository-name/`.

## Features

- **Repeatable analysis:** the same game always gives the same result (same ratings, accuracy and move classes). The engine is told how deep to search (and a node limit), never for how long, and its memory is cleared before every position. A faster computer only finishes sooner. Profiles: Fast (depth 12), Standard (depth 16, default), Deep (depth 20).
- **Self-healing engine:** if the engine crashes or stops answering, a fresh one is started and the position is tried again (up to three times) before an error is shown. Finished positions are kept, so "Try again" continues where it stopped.
- **Explain:** Ollie plays the engine's idea on the board, slowly and smoothly. For a weak move he first shows the move and what the engine expects after it, then goes back and plays what the engine preferred. Arrows show the engine's top two choices. Pause, Back, Next and Close are available (keys: Space, ← →, Esc).
- White and gray board.
- Paste a PGN, or open a shared link.
- Move classes: Brilliant (!!), Great (!), Best, Excellent, Good, Inaccuracy (?!), Mistake (?), Miss (Ø), Blunder (??), Forced, Book.
- A small icon on the top-right corner of the destination square of each move.
- "Best move" button: draws the engine's best move as an arrow and Ollie explains it. Nothing is shown before you ask.
- Star button next to Ollie: a detailed explanation of the current move.
- Engine lines below the board. Click a move to play the line on the board.
- Coach Ollie (an owl) comments on every move: material lost or won, mate threats, book moves. "Retry" takes you back to try a better move.
- Opening name and the move where the game left theory (a small hand-written book, see `src/lib/openings.ts`).
- Play mode: a white mesh covers the board. Click a piece, then a square (rules checked by chess.js). The eval bar, the move icon and Ollie react to every move. "Undo move" and "Exit play mode" return.
- Summary: counts per class for White and Black, estimated rating and accuracy.
- Share by link (PGN in the URL hash) or export an annotated PGN.
- Keys: ← → Home End, F flips the board. During Explain: Space pauses, ← → step, Esc closes.
- Sound effects (move, capture, castle, check, checkmate, promotion, analysis done) are synthesized in the browser with the Web Audio API as wooden, acoustic knocks. No audio files. Toggle with "Sound".

## How moves, accuracy and rating are estimated

Confirmed from Chess.com's public pages (Help: "How are moves classified?", the "New Classification System in Game Review" announcement, Terms: Game Review) versus our own approximations:

- **Winning chances** come from the engine score with the logistic curve published by Lichess, flattened for low ratings when the PGN has an Elo (Chess.com says its thresholds depend on rating; the exact curve is unpublished, so this is an approximation). A move is classified by the winning chances it loses: Excellent up to 2 points, Good up to 5, Inaccuracy up to 10, Mistake up to 20, Blunder above 20 (these cut-offs follow Chess.com's expected-points table).
- **Blunder** also needs a real consequence: material lost within the next 4 plies, or a forced mate allowed. Otherwise it is shown as a Mistake (as in Chess.com's announcement).
- **Miss (Ø):** the opponent just made a mistake (lost 5+ points), you were clearly better, and your move lost 5+ points, so you did not punish it. A forced mate in 1 that is not played is also a Miss. The numeric thresholds are our approximation.
- **Brilliant (!!):** a best or near-best move that sacrifices material (2+ pawns of value, 3+ at 1800 Elo and above), leaves you in a good position, and where the best alternative was not already winning outright. This follows Chess.com's description; the exact rule is unpublished.
- **Mate rule:** giving up a forced mate, or walking into one, costs at least an Inaccuracy, a Mistake or a Blunder, even when winning chances barely change. Already lost positions are penalised less.
- **Accuracy** per move uses the Lichess formula. For the whole game, moves are weighted by how volatile the position was, and the result is averaged with the harmonic mean. This is not Chess.com's CAPS2, which is unpublished.
- **Estimated rating** is our own rough heuristic from the average winning chances lost per move, ignoring book moves, forced moves and quiet moves in decided positions. When the PGN has a rating, the estimate is blended with it. It is shown with an 80% range and is not a Chess.com rating.
- **Calibration:** `src/lib/calibration.test.ts` compares one game against Chess.com's numbers, and checks Brilliant on two famous games (Opera Game, Immortal Game) analysed locally with Stockfish. Accuracy for the weaker side can still differ by several points from Chess.com.

## Notes

- Promotions in exploration are always a queen.
- The opening book is small and has no ECO codes.
- The production build adds a Content-Security-Policy meta tag (same-origin only, no external requests).

## Credits

- Chess pieces and the owl are original drawings made for this project.
- Chess engine: Stockfish (GPL-3.0), loaded from the `stockfish` npm package.
- Rules and PGN: chess.js.
