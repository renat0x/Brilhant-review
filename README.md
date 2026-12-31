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
- **Explain:** Ollie plays the engine's idea on the board, slowly and smoothly. He states the main idea in one sentence, names forks, pins, skewers and mate threats when the board confirms them, and for a weak move goes back to play what the engine preferred. Arrows show the engine's top two choices. Pause, Back, Next, Close and a normal/slow speed are available (keys: Space, ← →, Esc).
- **Best:** when a better move existed, the played move is taken back on the board and the engine's move is played in its place, with a short comparison. "Back to game", "Explain" and "Replay".
- **Show threat:** what the player who just moved would do if the move were ignored (red arrow).
- **Ollie points at the board:** short remarks that light up the pieces and squares he is talking about. The same game always gets the same remarks.
- **Game graph:** white area against dark area, dots on notable moves, click or drag to jump to a move. Shown in the Summary and above the move list.
- **Skill grades:** Opening, Tactics, Strategy, Endgame and Time for both players (our own method). Time needs clock times (`[%clk]`) in the PGN.
- White and gray board.
- Paste a PGN, or open a shared link.
- Move classes: Brilliant (!!), Great (!), Best, Excellent, Good, Inaccuracy (?!), Mistake (?), Miss (Ø), Blunder (??), Forced, Book.
- A small icon on the top-right corner of the destination square of each move.
- Star button next to Ollie: a detailed explanation of the current move.
- Engine lines below the board. Click a move to play the line on the board.
- Coach Ollie (an owl) comments on every move: material lost or won, mate threats, book moves. "Retry" takes you back to try a better move.
- Opening name and the move where the game left theory (a small hand-written book, see `src/lib/openings.ts`).
- Play mode: a white mesh covers the board. Click a piece, then a square (rules checked by chess.js). The eval bar, the move icon and Ollie react to every move. "Undo move" and "Exit play mode" return.
- Summary: game graph, counts per class for White and Black, estimated rating, accuracy and skill grades.
- Share by link (PGN in the URL hash) or export an annotated PGN.
- Keys: ← → Home End, F flips the board. During Explain: Space pauses, ← → step, Esc closes.
- Sound effects (move, capture, castle, check, checkmate, promotion, analysis done) are synthesized in the browser with the Web Audio API as wooden, acoustic knocks. No audio files. Toggle with "Sound".

## How moves, accuracy and rating are estimated

Confirmed from Chess.com's public pages (Help: "How are moves classified?", the "New Classification System in Game Review" announcement, Terms: Game Review) versus our own approximations:

- **Winning chances** come from the engine score with the logistic curve published by Lichess, flattened for low ratings when the PGN has an Elo (Chess.com says its thresholds depend on rating; the exact curve is unpublished, so this is an approximation). A move is classified by the winning chances it loses: Excellent up to 2 points, Good up to 5, Inaccuracy up to 10, Mistake up to 20, Blunder above 20 (these cut-offs follow Chess.com's expected-points table).
- **Blunder** also needs a real consequence: material lost within the next 4 plies, or a forced mate allowed. Otherwise it is shown as a Mistake (as in Chess.com's announcement), or as a Miss when a won position was let slip without losing material. A move that still leaves you clearly ahead is also only a Mistake.
- **Miss (Ø):** the opponent just made a mistake (lost 5+ points), you were clearly better, and your move lost 5+ points, so you did not punish it. A forced mate in 1 that is not played is also a Miss. The numeric thresholds are our approximation.
- **Brilliant (!!):** a best or near-best move that gives up material (2+ pawns of value, 3+ at 1800 Elo and above) that was not already hanging, leaves you in a good position, and where the alternative was not already winning outright. This follows Chess.com's description; the exact rule is unpublished.
- **Great (!):** the only move that keeps the position, or the move that punishes a mistake. A plain recapture does not count.
- **Mate rule:** giving up a forced mate, or walking into one, costs at least an Inaccuracy, a Mistake or a Blunder, even when winning chances barely change. Already lost positions are penalised less.
- **Accuracy:** each move is scored from the winning chances and the centipawns it lost; the game value is the harmonic mean. This is not Chess.com's CAPS2, which is unpublished.
- **Estimated rating:** a single number from the accuracy, starting from the rating in the PGN when there is one. It is not a Chess.com rating.
- **Skill grades:** Opening is the first ten moves, Endgame starts when little material is left, Tactics are the moves with something concrete at stake and Strategy the quiet middlegame. Time looks for bad moves played in a hurry or in time trouble. Chess.com does not publish its method, so grades can differ.
- **Calibration:** `src/lib/calibration.test.ts` compares three games against Chess.com's numbers. Three games are a small sample: other games can differ more.

## Notes

- Promotions in exploration are always a queen.
- The opening book is small and has no ECO codes.
- The production build adds a Content-Security-Policy meta tag (same-origin only, no external requests).

## Credits

- Chess pieces and the owl are original drawings made for this project.
- Chess engine: Stockfish (GPL-3.0), loaded from the `stockfish` npm package.
- Rules and PGN: chess.js.
