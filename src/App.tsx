import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./App.css";
import Board from "./components/Board";
import type { BoardArrow, GhostPiece, SlideInfo } from "./components/Board";
import Controls from "./components/Controls";
import CoachDetail from "./components/CoachDetail";
import CoachPanel from "./components/CoachPanel";
import type { CoachRemark, DemoControls } from "./components/CoachPanel";
import DemoStrip from "./components/DemoStrip";
import type { StripMove } from "./components/DemoStrip";
import EvalBar from "./components/EvalBar";
import EvalGraph from "./components/EvalGraph";
import ExplorePanel from "./components/ExplorePanel";
import MoveList from "./components/MoveList";
import OpeningBar from "./components/OpeningBar";
import PgnInput from "./components/PgnInput";
import Summary from "./components/Summary";
import VariantPanel from "./components/VariantPanel";
import { analyzeGame, evaluatePosition } from "./lib/analysis";
import { EvalCache } from "./lib/cache";
import { detailedExplanation } from "./lib/explain";
import { describeMove } from "./lib/coach";
import { classifyMoves, judgeMove, playerElo, summarize } from "./lib/classify";
import { CancelledError, disposeEngine, getEngine } from "./lib/engine";
import { buildBestDemo, buildDemo, countSteps, STEP_MS } from "./lib/demo";
import type { Demo, DemoInput } from "./lib/demo";
import { moveTalk } from "./lib/talk";
import { describeThreat, threatPosition } from "./lib/threat";
import type { Threat } from "./lib/threat";
import { legalTargets, numberedMoves, playMove, playUciMove, rookMoveFor } from "./lib/explore";
import { DEFAULT_PROFILE } from "./lib/limits";
import { isMuted, playSound, setMuted, soundForSan } from "./lib/sound";
import type { AnalysisProfile } from "./lib/limits";
import { detectOpening } from "./lib/openings";
import { buildShareLink, exportAnnotatedPgn, parsePgn, readSharedPgn, START_FEN } from "./lib/pgn";
import type {
  Classification,
  ExploreMove,
  GameSummary,
  OpeningInfo,
  ParsedGame,
  PositionEval,
} from "./lib/types";
import type { PieceType } from "./components/Piece";
import { BAD_CLASSES } from "./lib/types";

type Phase = "input" | "analyzing" | "ready" | "error";
type Tab = "moves" | "summary";

interface Nav {
  ply: number;
  key: number; // changes on every navigation (restarts the slide animation)
  forward: boolean;
}

interface Explore {
  basePly: number;
  moves: ExploreMove[];
}

const evalCache = new EvalCache();

/** Moves that leave nothing for the "Best" button to show. */
const NOTHING_BETTER: Classification[] = ["book", "brilliant", "great", "best", "forced"];
/** How much longer each step stays when the speed is set to slow. */
const SLOW_FACTOR = 1.6;
const SPEED_KEY = "brillhant-speed";

function readSlow(): boolean {
  try {
    return localStorage.getItem(SPEED_KEY) === "slow";
  } catch {
    return false;
  }
}

/** Ollie's demonstration while it runs: where it is, and whether it is playing. */
interface DemoState {
  demo: Demo;
  mode: "explain" | "best";
  chapter: number;
  step: number;
  playing: boolean;
  tick: number; // changes with every step, so the animations restart
}

/** The demonstration one step further (stops at the end). */
function forward(s: DemoState, tick: number): DemoState {
  const steps = s.demo.chapters[s.chapter].steps.length;
  if (s.step + 1 < steps) return { ...s, step: s.step + 1, tick };
  if (s.chapter + 1 < s.demo.chapters.length)
    return { ...s, chapter: s.chapter + 1, step: 0, tick };
  return { ...s, playing: false };
}

/** The demonstration one step back. */
function backward(s: DemoState, tick: number): DemoState {
  if (s.step > 0) return { ...s, step: s.step - 1, tick };
  if (s.chapter > 0) {
    const chapter = s.chapter - 1;
    return { ...s, chapter, step: s.demo.chapters[chapter].steps.length - 1, tick };
  }
  return s;
}

export default function App() {
  const [phase, setPhase] = useState<Phase>("input");
  const [text, setText] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [inputNotice, setInputNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 1 });

  const [game, setGame] = useState<ParsedGame | null>(null);
  const [evals, setEvals] = useState<PositionEval[]>([]);
  const [opening, setOpening] = useState<OpeningInfo | null>(null);
  const [summary, setSummary] = useState<GameSummary | null>(null);

  const [nav, setNav] = useState<Nav>({ ply: 0, key: 0, forward: false });
  const [tab, setTab] = useState<Tab>("moves");
  const [flipped, setFlipped] = useState(false);
  const [slowDemo, setSlowDemo] = useState(readSlow);
  // The threat on screen, for the position it was asked about (null while the engine looks).
  const [threat, setThreat] = useState<{ fen: string; found: Threat | null } | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [playMode, setPlayMode] = useState(false);

  const [explore, setExplore] = useState<Explore | null>(null);
  const [slideExplore, setSlideExplore] = useState<SlideInfo | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [exploreError, setExploreError] = useState<string | null>(null);
  const [retryNote, setRetryNote] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [muted, setMutedState] = useState(isMuted());
  const [demoState, setDemoState] = useState<DemoState | null>(null);

  const profileRef = useRef<AnalysisProfile>(DEFAULT_PROFILE);
  const textRef = useRef("");
  const abortRef = useRef<AbortController | null>(null);
  const runRef = useRef(0); // identifies the current analysis
  const tokenRef = useRef(0); // identifies the current exploration request
  const slideKeyRef = useRef(0);
  const threatRef = useRef(0); // identifies the current threat request
  const toastTimer = useRef<number | undefined>(undefined);
  const sharedChecked = useRef(false);

  const total = game?.moves.length ?? 0;
  const ply = nav.ply;

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  /* ---------- Analysis ---------- */

  const startAnalysis = useCallback(async (pgnText: string, profile: AnalysisProfile) => {
    setInputError(null);
    setInputNotice(null);
    setFailure(null);
    let parsed: ParsedGame;
    try {
      parsed = parsePgn(pgnText);
    } catch (e) {
      setInputError(e instanceof Error ? e.message : "This PGN could not be read.");
      setPhase("input");
      return;
    }

    setDemoState(null);
    textRef.current = pgnText;
    profileRef.current = profile;
    const run = ++runRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    tokenRef.current++;

    setText(pgnText);
    setExplore(null);
    setSelected(null);
    setRetryNote(null);
    setPlayMode(false);
    setThreat(null);
    setGame(null);
    setSummary(null);
    setProgress({ done: 0, total: parsed.fens.length });
    setPhase("analyzing");

    try {
      const found = detectOpening(parsed);
      const results = await analyzeGame(
        parsed,
        profile,
        getEngine(),
        evalCache,
        (done, all) => {
          if (run === runRef.current) setProgress({ done, total: all });
        },
        controller.signal,
      );
      if (run !== runRef.current) return;
      classifyMoves(parsed, results, found);
      setGame(parsed);
      setEvals(results);
      setOpening(found);
      setSummary(summarize(parsed.moves, parsed.headers));
      setNav({ ply: 0, key: 0, forward: false });
      setTab("summary");
      setPhase("ready");
      playSound("notify");
    } catch (e) {
      if (run !== runRef.current) return;
      if (e instanceof CancelledError) {
        setPhase("input");
        return;
      }
      setFailure(e instanceof Error ? e.message : "The analysis failed.");
      setPhase("error");
    }
  }, []);

  const cancelAnalysis = () => {
    abortRef.current?.abort();
    disposeEngine();
    runRef.current++;
    setPhase("input");
  };

  const newGame = () => {
    setDemoState(null);
    runRef.current++;
    tokenRef.current++;
    setExplore(null);
    setPlayMode(false);
    setGame(null);
    setSummary(null);
    setInputNotice(null);
    setNav({ ply: 0, key: 0, forward: false });
    setPhase("input");
  };

  useEffect(() => {
    if (sharedChecked.current) return;
    sharedChecked.current = true;
    void readSharedPgn().then((shared) => {
      if (!shared) return;
      setText(shared);
      setInputNotice("Shared PGN loaded. Choose a profile and click Analyze game.");
    });
  }, []);

  /* ---------- Navigation ---------- */

  const clearExplore = useCallback(() => {
    tokenRef.current++;
    setExplore(null);
    setSelected(null);
    setEvaluating(false);
    setExploreError(null);
    setRetryNote(null);
  }, []);

  const goTo = useCallback(
    (target: number) => {
      const next = Math.max(0, Math.min(total, target));
      setDemoState(null);
      clearExplore();
      setNav((n) => ({ ply: next, key: ++slideKeyRef.current, forward: next === n.ply + 1 }));
    },
    [total, clearExplore],
  );

  /* ---------- What is shown on the board ---------- */

  const lastExplore = explore ? explore.moves[explore.moves.length - 1] : null;
  const gameMove = !explore && game && ply > 0 ? game.moves[ply - 1] : null;
  const shownMove = lastExplore ?? gameMove;

  const soundFen = useRef<string | null>(null);
  const shownSan = shownMove?.san ?? null;
  const shownFen = shownMove?.fenAfter ?? null;
  useEffect(() => {
    if (phase !== "ready") {
      soundFen.current = null;
      return;
    }
    if (shownSan && shownFen && shownFen !== soundFen.current) playSound(soundForSan(shownSan));
    soundFen.current = shownFen;
  }, [phase, shownSan, shownFen]);

  const demoStep = demoState
    ? (demoState.demo.chapters[demoState.chapter]?.steps[demoState.step] ?? null)
    : null;

  // Sounds for the moves of the demonstration.
  const demoSan = demoStep?.san ?? null;
  const demoTick = demoState?.tick ?? 0;
  useEffect(() => {
    if (demoSan) playSound(soundForSan(demoSan));
  }, [demoSan, demoTick]);

  const displayFen = demoStep
    ? demoStep.fen
    : lastExplore
      ? lastExplore.fenAfter
      : (game?.fens[ply] ?? START_FEN);

  const displayEval: PositionEval | null = useMemo(() => {
    if (phase !== "ready") return null;
    if (lastExplore) return lastExplore.eval;
    return evals[ply] ?? null;
  }, [phase, lastExplore, evals, ply]);

  // The bar keeps the previous score while an explored move is still being evaluated.
  const barScore = useMemo(() => {
    if (phase !== "ready") return null;
    if (demoStep) return demoStep.score;
    if (displayEval) return displayEval.lines[0]?.score ?? null;
    if (explore) {
      const prev =
        explore.moves.length > 1
          ? explore.moves[explore.moves.length - 2].eval
          : evals[explore.basePly];
      return prev?.lines[0]?.score ?? null;
    }
    return null;
  }, [phase, demoStep, displayEval, explore, evals]);

  // A threat belongs to one position: moving on drops it.
  useEffect(() => {
    threatRef.current++;
    setThreat(null);
  }, [displayFen]);

  const slide: SlideInfo | null = demoStep
    ? demoStep.from && demoStep.to
      ? { from: demoStep.from, to: demoStep.to, key: demoTick, also: demoStep.also }
      : null
    : explore
      ? slideExplore
      : gameMove && nav.forward
        ? {
            from: gameMove.from,
            to: gameMove.to,
            key: nav.key,
            also: rookMoveFor(gameMove.san, gameMove.color),
          }
        : null;
  const ghost: GhostPiece | null =
    demoStep?.captured && demoStep.from
      ? {
          square: demoStep.captured.square,
          type: demoStep.captured.type as PieceType,
          color: demoStep.captured.color,
          key: demoTick,
        }
      : null;

  const targets = useMemo(
    () => (phase === "ready" && playMode && selected ? legalTargets(displayFen, selected) : []),
    [phase, playMode, selected, displayFen],
  );

  /* ---------- Exploring variations ---------- */

  const evaluateExplore = useCallback(
    async (state: Explore, index: number) => {
      if (!game) return;
      const token = ++tokenRef.current;
      setEvaluating(true);
      setExploreError(null);
      const profile = profileRef.current;
      try {
        const engine = getEngine();
        const move = state.moves[index];
        const prev = index > 0 ? state.moves[index - 1] : null;
        const before =
          index === 0
            ? evals[state.basePly]
            : (prev?.eval ?? (await evaluatePosition(move.fenBefore, profile, engine, evalCache)));
        const after = await evaluatePosition(move.fenAfter, profile, engine, evalCache);
        if (token !== tokenRef.current) return;

        const verdict = judgeMove(move, before, after, {
          elo: playerElo(game.headers, move.color),
          // Only the first explored move follows a move of the real game.
          opponentLoss: index === 0 ? (game.moves[state.basePly - 1]?.winLoss ?? 0) : 0,
        });
        const comment = describeMove({
          san: move.san,
          uci: move.uci,
          color: move.color,
          fenBefore: move.fenBefore,
          fenAfter: move.fenAfter,
          classification: verdict.classification,
          bestSan: verdict.bestSan,
          bestUci: verdict.bestUci,
          before,
          after,
          ply: state.basePly + index,
          openingName: null,
        });
        setExplore((cur) => {
          if (!cur || cur.moves[index]?.fenAfter !== move.fenAfter) return cur;
          const moves = cur.moves.slice();
          moves[index] = {
            ...move,
            eval: after,
            classification: verdict.classification,
            comment,
            bestSan: verdict.bestSan,
          };
          return { ...cur, moves };
        });
        setEvaluating(false);
      } catch (e) {
        if (token !== tokenRef.current || e instanceof CancelledError) return;
        setEvaluating(false);
        setExploreError(
          e instanceof Error ? e.message : "The engine could not evaluate this move.",
        );
      }
    },
    [game, evals],
  );

  const addExploreMoves = useCallback(
    (added: ExploreMove[]) => {
      if (added.length === 0) return;
      const state: Explore = explore
        ? { ...explore, moves: [...explore.moves, ...added] }
        : { basePly: ply, moves: added };
      const last = added[added.length - 1];
      setExplore(state);
      setSelected(null);
      setRetryNote(null);
      setSlideExplore({ from: last.from, to: last.to, key: ++slideKeyRef.current });
      void evaluateExplore(state, state.moves.length - 1);
    },
    [explore, ply, evaluateExplore],
  );

  const tryMove = (from: string, to: string) => {
    if (!game || !playMode) return;
    const move = playMove(displayFen, from, to);
    if (!move) {
      setSelected(null);
      return;
    }
    addExploreMoves([move]);
  };

  const playLine = (ucis: string[]) => {
    setDemoState(null);
    setPlayMode(true);
    setTab("moves");
    let fen = displayFen;
    const added: ExploreMove[] = [];
    for (const u of ucis) {
      const m = playUciMove(fen, u);
      if (!m) break;
      added.push(m);
      fen = m.fenAfter;
    }
    addExploreMoves(added);
  };

  const undoExplore = useCallback(() => {
    if (!explore) return;
    tokenRef.current++;
    setEvaluating(false);
    setExploreError(null);
    setSelected(null);
    if (explore.moves.length <= 1) {
      setNav((n) => ({ ...n, ply: explore.basePly, key: ++slideKeyRef.current, forward: false }));
      setExplore(null);
    } else {
      setExplore({ ...explore, moves: explore.moves.slice(0, -1) });
    }
  }, [explore]);

  const onSquareClick = (square: string) => {
    if (phase !== "ready" || !playMode || demoState) return;
    if (selected && targets.includes(square)) {
      tryMove(selected, square);
      return;
    }
    if (square === selected) {
      setSelected(null);
      return;
    }
    setSelected(legalTargets(displayFen, square).length > 0 ? square : null);
  };

  const retry = () => {
    const note = "Try again: can you find a better move?";
    if (explore) {
      undoExplore();
    } else {
      goTo(ply - 1);
    }
    setRetryNote(note);
  };

  const stopDemo = useCallback(() => setDemoState(null), []);

  const stepDemo = useCallback((dir: 1 | -1) => {
    setDemoState((s) =>
      s ? (dir === 1 ? forward(s, ++slideKeyRef.current) : backward(s, ++slideKeyRef.current)) : s,
    );
  }, []);

  const toggleDemo = useCallback(() => {
    setDemoState((s) => {
      if (!s) return s;
      if (s.playing) return { ...s, playing: false };
      const last = s.demo.chapters.length - 1;
      const atEnd = s.chapter === last && s.step === s.demo.chapters[last].steps.length - 1;
      const tick = ++slideKeyRef.current;
      return atEnd
        ? { ...s, chapter: 0, step: 0, playing: true, tick }
        : { ...s, playing: true, tick: s.tick };
    });
  }, []);

  /* ---------- Keyboard ---------- */

  useEffect(() => {
    if (phase !== "ready") return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && ["TEXTAREA", "INPUT", "SELECT"].includes(el.tagName)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "f" || e.key === "F") {
        setFlipped((f) => !f);
      } else if (demoState) {
        if (e.key === "Escape") stopDemo();
        else if (e.key === " ") {
          e.preventDefault();
          toggleDemo();
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          stepDemo(1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          stepDemo(-1);
        }
      } else if (playMode) {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          undoExplore();
        }
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goTo(ply - 1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goTo(ply + 1);
      } else if (e.key === "Home") {
        e.preventDefault();
        goTo(0);
      } else if (e.key === "End") {
        e.preventDefault();
        goTo(total);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, playMode, demoState, ply, total, goTo, undoExplore, stopDemo, toggleDemo, stepDemo]);

  /* ---------- Share and export ---------- */

  const share = async () => {
    if (!game) return;
    try {
      const link = await buildShareLink(game.pgn);
      await navigator.clipboard.writeText(link);
      showToast("Link copied");
    } catch {
      showToast("Could not copy the link");
    }
  };

  const exportPgn = () => {
    if (!game) return;
    const blob = new Blob([exportAnnotatedPgn(game, evals)], { type: "application/x-chess-pgn" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "brillhant-review.pgn";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  /* ---------- Render ---------- */

  const whiteName = game?.headers.White || "White";
  const blackName = game?.headers.Black || "Black";
  const whiteElo = game?.headers.WhiteElo;
  const blackElo = game?.headers.BlackElo;

  const playerRow = (color: "w" | "b") => {
    const name = color === "w" ? whiteName : blackName;
    const elo = color === "w" ? whiteElo : blackElo;
    return (
      <div className="player">
        <span className={`dot dot-${color}`} />
        <span className="truncate">{name}</span>
        {elo && elo !== "?" && <span className="elo">({elo})</span>}
      </div>
    );
  };

  const detail = useMemo(() => {
    if (!shownMove || !shownMove.classification || !game) return null;
    let before: PositionEval | undefined;
    let after: PositionEval | null | undefined;
    let accuracy: number | null = null;
    let openingName: string | null = null;
    if (lastExplore && explore) {
      const idx = explore.moves.length - 1;
      before = idx === 0 ? evals[explore.basePly] : (explore.moves[idx - 1].eval ?? undefined);
      after = lastExplore.eval;
    } else {
      before = evals[ply - 1];
      after = evals[ply];
      accuracy = game.moves[ply - 1]?.accuracy ?? null;
      openingName = opening?.namesByPly[ply] ?? null;
    }
    if (!before || !after) return null;
    if (lastExplore) {
      accuracy = judgeMove(lastExplore, before, after, {
        elo: playerElo(game.headers, lastExplore.color),
      }).accuracy;
    }
    return detailedExplanation({
      san: shownMove.san,
      uci: shownMove.uci,
      color: shownMove.color,
      fenBefore: shownMove.fenBefore,
      fenAfter: shownMove.fenAfter,
      classification: shownMove.classification,
      comment: shownMove.comment,
      bestSan: shownMove.bestSan,
      bestUci: before.lines[0]?.pv[0] ?? null,
      before,
      after,
      accuracy,
      openingName,
    });
  }, [shownMove, lastExplore, explore, game, evals, ply, opening]);

  /* ---------- Ollie's demonstration ("Explain") ---------- */

  // What the demonstration is about: the move on the board, or the position at the start.
  const explainInput = useMemo<DemoInput | null>(() => {
    if (phase !== "ready" || !game) return null;
    if (!shownMove) {
      return displayEval ? { fenBefore: displayFen, before: displayEval } : null;
    }
    let before: PositionEval | undefined;
    let after: PositionEval | null | undefined;
    if (lastExplore && explore) {
      const idx = explore.moves.length - 1;
      before = idx === 0 ? evals[explore.basePly] : (explore.moves[idx - 1].eval ?? undefined);
      after = lastExplore.eval;
    } else {
      before = evals[ply - 1];
      after = evals[ply];
    }
    if (!before || !after) return null;
    return {
      fenBefore: shownMove.fenBefore,
      before,
      played: {
        uci: shownMove.uci,
        san: shownMove.san,
        color: shownMove.color,
        classification: shownMove.classification,
        comment: shownMove.comment,
        after,
      },
    };
  }, [phase, game, shownMove, displayEval, displayFen, lastExplore, explore, evals, ply]);

  const runDemo = (demo: Demo, mode: DemoState["mode"]) => {
    if (demo.chapters.length === 0) {
      showToast("The engine has no line to show here");
      return;
    }
    setSelected(null);
    setDemoState({ demo, mode, chapter: 0, step: 0, playing: true, tick: ++slideKeyRef.current });
  };

  const startExplain = () => {
    if (explainInput) runDemo(buildDemo(explainInput), "explain");
  };

  // Explaining from "Best" is about the better move, not about the one that was played.
  const explainBest = () => {
    if (!explainInput) return;
    const { fenBefore, before } = explainInput;
    runDemo(buildDemo({ fenBefore, before }), "explain");
  };

  const startBest = () => {
    if (explainInput) runDemo(buildBestDemo(explainInput), "best");
  };

  const playedMove = explainInput?.played ?? null;
  const engineChoice = explainInput?.before.lines[0]?.pv[0] ?? null;
  const canBest =
    playedMove !== null &&
    playedMove.classification !== null &&
    !NOTHING_BETTER.includes(playedMove.classification) &&
    engineChoice !== null &&
    engineChoice !== playedMove.uci;
  const bestHint = canBest
    ? "Take the move back and see the engine's choice"
    : playedMove
      ? "There is no better move to show here"
      : "Go to a move to compare it with the engine's choice";

  /* ---------- Ollie's remarks and "Show threat" ---------- */

  const talk = useMemo(() => {
    if (!shownMove?.classification || !explainInput) return null;
    return moveTalk({
      uci: shownMove.uci,
      color: shownMove.color,
      fenBefore: shownMove.fenBefore,
      fenAfter: shownMove.fenAfter,
      classification: shownMove.classification,
      bestUci: explainInput.before.lines[0]?.pv[0] ?? null,
      ply: explore ? explore.basePly + explore.moves.length : ply,
    });
  }, [shownMove, explainInput, explore, ply]);

  // There is no threat to ask about before the first move.
  const threatened = useMemo(
    () => (phase === "ready" && shownMove ? threatPosition(displayFen) : null),
    [phase, shownMove, displayFen],
  );
  const threatNow = threat && threat.fen === displayFen ? threat : null;

  const toggleThreat = async () => {
    const current = displayEval?.lines[0]?.score;
    if (threatNow) {
      threatRef.current++;
      setThreat(null);
      return;
    }
    if (!threatened || !current) return;
    const token = ++threatRef.current;
    const fen = displayFen;
    setThreat({ fen, found: null });
    try {
      const free = await evaluatePosition(
        threatened.fen,
        profileRef.current,
        getEngine(),
        evalCache,
      );
      if (token !== threatRef.current) return;
      const found = describeThreat(threatened, free, current);
      setThreat(found ? { fen, found } : null);
      if (!found) showToast("The engine found no threat");
    } catch (e) {
      if (token !== threatRef.current || e instanceof CancelledError) return;
      setThreat(null);
      showToast("The engine could not look for a threat");
    }
  };

  const threatHint = threatened
    ? "See what happens if the last move is ignored"
    : shownMove
      ? "The move gives check or ends the game, so it cannot be ignored"
      : "Go to a move to see what it threatens";

  // What the board points at: the demonstration, else the threat, else Ollie's remark.
  const pointing = !demoStep && phase === "ready" && !retryNote ? talk : null;
  const arrows: BoardArrow[] = demoStep
    ? demoStep.arrows
    : threatNow?.found
      ? [{ from: threatNow.found.from, to: threatNow.found.to, tone: "threat" }]
      : (pointing?.arrows ?? []);
  const highlights = demoStep
    ? demoStep.highlights
    : (threatNow?.found?.squares ?? pointing?.squares ?? []);
  const remark: CoachRemark | null = threatNow
    ? {
        text: threatNow.found?.text ?? "Let me see what is being threatened...",
        threat: true,
      }
    : pointing
      ? { text: pointing.text, threat: false }
      : null;

  // Moves on by itself while playing, with enough time to read each caption.
  const demoPlaying = demoState?.playing ?? false;
  const demoChapter = demoState?.chapter ?? 0;
  const demoStepIndex = demoState?.step ?? 0;
  const demoKind = demoStep?.kind ?? null;
  useEffect(() => {
    if (!demoPlaying || demoKind === null) return;
    const timer = window.setTimeout(
      () => {
        setDemoState((s) =>
          s && s.playing && s.chapter === demoChapter && s.step === demoStepIndex
            ? forward(s, ++slideKeyRef.current)
            : s,
        );
      },
      STEP_MS[demoKind] * (slowDemo ? SLOW_FACTOR : 1),
    );
    return () => window.clearTimeout(timer);
  }, [demoPlaying, demoKind, demoChapter, demoStepIndex, demoTick, slowDemo]);

  // The demonstration ends when the game is left or another tab is opened.
  useEffect(() => {
    if (phase !== "ready" || tab !== "moves") setDemoState(null);
  }, [phase, tab]);

  const demoControls: DemoControls | null = useMemo(() => {
    if (!demoState) return null;
    const { demo, chapter, step } = demoState;
    const done = demo.chapters.slice(0, chapter).reduce((n, c) => n + c.steps.length, 0) + step + 1;
    const lastChapter = demo.chapters.length - 1;
    return {
      title: demo.chapters[chapter].title,
      progress: `${done} / ${countSteps(demo)}`,
      playing: demoState.playing,
      atEnd: chapter === lastChapter && step === demo.chapters[lastChapter].steps.length - 1,
      canBack: chapter > 0 || step > 0,
      onToggle: toggleDemo,
      onBack: () => stepDemo(-1),
      onNext: () => stepDemo(1),
      onClose: stopDemo,
      slow: slowDemo,
      onSpeed: () => {
        setSlowDemo((v) => {
          try {
            localStorage.setItem(SPEED_KEY, v ? "normal" : "slow");
          } catch {
            /* the choice then lasts until the page is closed */
          }
          return !v;
        });
      },
      best: null,
    };
  }, [demoState, toggleDemo, stepDemo, stopDemo, slowDemo]);

  // "Best" has its own buttons: explain the better move, or see it again.
  const coachDemo: DemoControls | null =
    demoControls && demoState?.mode === "best"
      ? {
          ...demoControls,
          best: {
            onExplain: explainBest,
            onReplay: () =>
              setDemoState((s) =>
                s ? { ...s, chapter: 0, step: 0, playing: true, tick: ++slideKeyRef.current } : s,
              ),
          },
        }
      : demoControls;

  // The line under the board: the moves of the chapter, with the one on the board marked.
  const demoLine: StripMove[] = useMemo(() => {
    if (!demoState) return [];
    const steps = demoState.demo.chapters[demoState.chapter].steps;
    const movesOnly = steps.filter((x) => x.kind === "move");
    const labels = numberedMoves(
      steps[0].fen,
      movesOnly.map((x) => x.san ?? ""),
    );
    const current = steps.slice(0, demoState.step + 1).filter((x) => x.kind === "move").length;
    return labels.map((label, i) => ({
      label,
      state: i + 1 < current ? "done" : i + 1 === current ? "current" : "next",
    }));
  }, [demoState]);

  const canRetry =
    phase === "ready" &&
    shownMove !== null &&
    shownMove.classification !== null &&
    BAD_CLASSES.includes(shownMove.classification) &&
    !evaluating;

  const lastMark = demoStep
    ? demoStep.from && demoStep.to
      ? { from: demoStep.from, to: demoStep.to }
      : null
    : shownMove
      ? { from: shownMove.from, to: shownMove.to }
      : null;
  const badge = demoStep
    ? demoStep.badge && demoStep.to
      ? { square: demoStep.to, type: demoStep.badge }
      : null
    : shownMove && shownMove.classification
      ? { square: shownMove.to, type: shownMove.classification }
      : null;

  const graph =
    game && evals.length === game.fens.length ? (
      <EvalGraph
        evals={evals}
        moves={game.moves}
        ply={explore ? explore.basePly : ply}
        onSelect={(target) => {
          goTo(target);
          setTab("moves");
        }}
      />
    ) : null;

  return (
    <div className="app">
      <header className="app-header">
        <h1>BRILLHANT REVIEW</h1>
        <span className="tagline">Chess game analysis</span>
      </header>

      <main className="layout">
        <div className="layout-left">
          {playerRow(flipped ? "w" : "b")}
          <div className="board-wrap">
            <EvalBar score={barScore} flipped={flipped} />
            <Board
              fen={displayFen}
              flipped={flipped}
              lastMove={lastMark}
              badge={phase === "ready" ? badge : null}
              arrows={phase === "ready" ? arrows : []}
              highlights={phase === "ready" ? highlights : []}
              slide={slide}
              ghost={ghost}
              slow={demoStep !== null}
              veil={playMode && !demoStep}
              selected={selected}
              targets={targets}
              onSquareClick={onSquareClick}
            />
          </div>
          {playerRow(flipped ? "b" : "w")}
          {phase === "ready" && demoStep && <DemoStrip score={demoStep.score} moves={demoLine} />}
          {phase === "ready" && !demoStep && (
            <VariantPanel
              fen={displayFen}
              lines={displayEval ? displayEval.lines : null}
              onPlay={playLine}
            />
          )}
          {phase === "ready" && (
            <p className="hint board-hint">
              Use Play mode to try your own moves. Keys: ← → Home End, F flips the board.
            </p>
          )}
        </div>

        <div className="layout-right">
          {phase === "input" && (
            <PgnInput
              key={text}
              initialText={text}
              error={inputError}
              notice={inputNotice}
              onAnalyze={(t, p) => void startAnalysis(t, p)}
            />
          )}

          {phase === "analyzing" && (
            <section className="panel analyzing" aria-live="polite">
              <h2>Analyzing</h2>
              <p>
                Stockfish is checking position {Math.min(progress.done + 1, progress.total)} of{" "}
                {progress.total}...
              </p>
              <div className="progress">
                <div
                  className="progress-fill"
                  style={{ width: `${(progress.done / progress.total) * 100}%` }}
                />
              </div>
              <div className="row spaced">
                <button type="button" onClick={cancelAnalysis}>
                  Cancel
                </button>
              </div>
            </section>
          )}

          {phase === "error" && (
            <section className="panel error-panel" role="alert">
              <h2>Something went wrong</h2>
              <p className="error">{failure}</p>
              <p className="hint">
                Positions already analyzed are kept, so Try again continues where it stopped.
              </p>
              <div className="row">
                <button
                  type="button"
                  className="primary"
                  onClick={() => void startAnalysis(textRef.current, profileRef.current)}
                >
                  Try again
                </button>
                <button type="button" onClick={newGame}>
                  Edit PGN
                </button>
              </div>
            </section>
          )}

          {phase === "ready" && game && summary && (
            <>
              <div className="tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "moves"}
                  className={tab === "moves" ? "active" : ""}
                  onClick={() => setTab("moves")}
                >
                  Moves
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "summary"}
                  className={tab === "summary" ? "active" : ""}
                  onClick={() => setTab("summary")}
                >
                  Summary
                </button>
              </div>

              {tab === "summary" ? (
                <Summary
                  graph={graph}
                  summary={summary}
                  opening={opening}
                  whiteName={whiteName}
                  blackName={blackName}
                  onReview={() => {
                    goTo(0);
                    setTab("moves");
                  }}
                />
              ) : (
                <>
                  <CoachPanel
                    move={
                      shownMove
                        ? {
                            san: shownMove.san,
                            classification: shownMove.classification,
                            comment: shownMove.comment,
                          }
                        : null
                    }
                    score={displayEval?.lines[0]?.score ?? null}
                    note={demoStep ? demoStep.caption : retryNote}
                    thinking={evaluating && lastExplore !== null && lastExplore.eval === null}
                    remark={remark}
                    canRetry={canRetry}
                    onRetry={retry}
                    canBest={canBest && !evaluating}
                    bestHint={bestHint}
                    onBest={startBest}
                    threatOn={threatNow !== null}
                    canThreat={threatened !== null && displayEval !== null && !evaluating}
                    threatHint={threatHint}
                    onThreat={() => void toggleThreat()}
                    detailOn={detailOpen}
                    canDetail={detail !== null}
                    onDetail={() => setDetailOpen((v) => !v)}
                    canExplain={explainInput !== null && !evaluating}
                    onExplain={startExplain}
                    demo={coachDemo}
                  />
                  {detailOpen && detail && shownMove && (
                    <CoachDetail title={`${shownMove.san} in detail`} lines={detail} />
                  )}
                  {opening && (
                    <OpeningBar opening={opening} ply={explore ? explore.basePly : ply} />
                  )}
                  {graph}
                  {playMode ? (
                    <ExplorePanel
                      baseFen={game.fens[explore ? explore.basePly : ply]}
                      moves={explore ? explore.moves : []}
                      busy={evaluating}
                      error={exploreError}
                      onUndo={undoExplore}
                      onExit={() => {
                        goTo(explore ? explore.basePly : ply);
                        setPlayMode(false);
                      }}
                      onRetryEval={() =>
                        explore && void evaluateExplore(explore, explore.moves.length - 1)
                      }
                    />
                  ) : (
                    <MoveList moves={game.moves} ply={ply} onSelect={goTo} />
                  )}
                  {!playMode && (
                    <button
                      type="button"
                      className="play-toggle"
                      onClick={() => {
                        setDemoState(null);
                        setPlayMode(true);
                      }}
                    >
                      Play mode
                    </button>
                  )}
                  <Controls
                    ply={ply}
                    total={total}
                    locked={playMode}
                    onChange={goTo}
                    onFlip={() => setFlipped((f) => !f)}
                  />
                </>
              )}

              <div className="actions">
                <button type="button" onClick={() => void share()}>
                  Share link
                </button>
                <button type="button" onClick={exportPgn}>
                  Export PGN
                </button>
                <button type="button" onClick={newGame}>
                  New game
                </button>
              </div>
              <button
                type="button"
                className="link"
                aria-pressed={muted}
                onClick={() => {
                  setMuted(!muted);
                  setMutedState(!muted);
                }}
              >
                {muted ? "Sound: off" : "Sound: on"}
              </button>
            </>
          )}
        </div>
      </main>

      <footer className="app-footer">Engine: Stockfish.</footer>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
