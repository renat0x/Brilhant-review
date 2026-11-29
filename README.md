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

## Publish on GitHub Pages

```
npm install
npm run deploy
```

This builds the site and pushes the `dist` folder to the `gh-pages` branch
(using the `gh-pages` package). Then, on GitHub, go to
Settings → Pages and set the source to the `gh-pages` branch.

## Notes

- Promotions in exploration are always a queen.
- The opening book is small and has no ECO codes.

## Credits

- Chess pieces and the owl are original drawings made for this project.
- Chess engine: Stockfish (GPL-3.0), loaded from the `stockfish` npm package.
- Rules and PGN: chess.js.
