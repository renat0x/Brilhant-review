# BRILHANT REVIEW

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

- Paste a PGN, or open a shared link.
- Move classes: Brilliant (!!), Great (!), Best, Excellent, Good, Inaccuracy (?!), Mistake (?), Blunder (??), Forced, Book.
- A small icon on the top-right corner of the destination square of each move.
- "Best move" button: draws the engine's best move as an arrow and Ollie explains it. Nothing is shown before you ask.
- Star button next to Ollie: a detailed explanation of the current move.
- Engine lines below the board. Click a move to play the line on the board.
- Coach Ollie (an owl) comments on every move: material lost or won, mate threats, book moves. "Retry" takes you back to try a better move.
- Opening name and the move where the game left theory (a small hand-written book, see `src/lib/openings.ts`).
- Play mode: a white mesh covers the board. Click a piece, then a square (rules checked by chess.js). The eval bar, the move icon and Ollie react to every move. "Undo move" and "Exit play mode" return.
- Summary: counts per class for White and Black, estimated rating and accuracy.
- Share by link (PGN in the URL hash) or export an annotated PGN.
- Keys: ← → Home End, F flips the board.
- Sound effects (move, capture, castle, check, checkmate, promotion, analysis done) are synthesized in the browser with the Web Audio API as wooden, acoustic knocks. No audio files. Toggle with "Sound".

## How moves, accuracy and rating are estimated

- **Winning chances** come from the engine score with the logistic curve published by Lichess. A move is classified by how many percentage points of winning chances it loses: Excellent up to 2, Good up to 5, Inaccuracy up to 10, Mistake up to 20, Blunder above 20. These cut-offs are plausible but NOT verified against Chess.com (its numeric table is not readable on the official help page).
- **Mate rule:** giving up a forced mate, or walking into one, counts as at least an Inaccuracy (still clearly winning), a Mistake or a Blunder, even when winning chances barely change.
- **Accuracy** per move uses the Lichess formula. For the whole game, moves are weighted by how volatile the position was, and the result is averaged with the harmonic mean (the method Lichess describes; the window size and weight limits are an approximation). This is not Chess.com's CAPS2, which is unpublished.
- **Estimated rating** is our own rough heuristic: it uses the average winning chances lost per move, ignoring book moves, forced moves and quiet moves in already decided positions. It is shown with an 80% range, and marked "low confidence" with fewer than 10 counted moves. It is not calibrated on real games and it is not Chess.com's Game Rating.

## Notes

- Promotions in exploration are always a queen.
- The opening book is small and has no ECO codes.

## Credits

- Chess pieces and the owl are original drawings made for this project.
- Chess engine: Stockfish (GPL-3.0), loaded from the `stockfish` npm package.
- Rules and PGN: chess.js.
