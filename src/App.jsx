import { useState, useEffect, useCallback, useRef } from "react";

const BOARD_GAME_WORDS = [
  "CATAN", "RISK", "CLUE", "CHESS", "MONOPOLY", "SCRABBLE",
  "UNO", "SORRY", "LIFE", "PANDEMIC", "AZUL", "JENGA",
  "CRANIUM", "MANCALA", "BOGGLE", "YAHTZEE", "GLOOM",
  "CARCASSONNE", "DIXIT", "SPLENDOR", "TICKET", "CODENAMES",
  "DOMINION", "WINGSPAN", "EVERDELL", "PATCHWORK", "TAKENOKO",
  "CASCADIA", "PARKS", "ROOT", "DUNE", "BRASS", "QUACKS",
  "AGRICOLA", "NEMESIS", "ECLIPSE", "BARRAGE", "TROYES",
  "INIS", "TZOLKIN", "HIVE", "ONITAMA", "SUSHI",
];

const DIRECTIONS = [
  [0, 1], [1, 0], [1, 1], [-1, 1],
  [0, -1], [-1, 0], [-1, -1], [1, -1],
];

const SIZE_OPTIONS = [
  { size: 10, label: "10×10", words: 6, tag: "Quick" },
  { size: 12, label: "12×12", words: 8, tag: "Easy" },
  { size: 14, label: "14×14", words: 10, tag: "Medium" },
  { size: 16, label: "16×16", words: 12, tag: "Hard" },
  { size: 18, label: "18×18", words: 14, tag: "Expert" },
  { size: 20, label: "20×20", words: 18, tag: "Chaos" },
];

const COLOR_PRESETS = [
  { bg: "#ffffff", fg: "#1a1a1a", label: "Classic" },
  { bg: "#0c0a09", fg: "#fafaf9", label: "Dark" },
  { bg: "#fef3c7", fg: "#78350f", label: "Warm" },
  { bg: "#1e3a5f", fg: "#e0f2fe", label: "Ocean" },
  { bg: "#fce7f3", fg: "#831843", label: "Rose" },
];

const FOUND_COLORS = [
  "#e63946", "#f4a261", "#2a9d8f", "#457b9d",
  "#e76f51", "#8338ec", "#06d6a0", "#118ab2",
  "#ef476f", "#ffd166", "#073b4c", "#f72585",
  "#7209b7", "#3a86ff", "#fb5607", "#80ed99",
  "#c77dff", "#48bfe3",
];

function pickRandomWords(count, gridSize) {
  const eligible = BOARD_GAME_WORDS.filter(w => w.length <= gridSize);
  return [...eligible].sort(() => Math.random() - 0.5).slice(0, count);
}

function generatePuzzle(gridSize, wordCount) {
  const grid = Array.from({ length: gridSize }, () => Array(gridSize).fill(""));
  const words = pickRandomWords(wordCount, gridSize);
  const placed = [];
  const placements = [];
  for (const word of words) {
    let attempts = 0, didPlace = false;
    while (attempts < 300 && !didPlace) {
      attempts++;
      const dir = DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)];
      const minR = dir[0] < 0 ? word.length - 1 : 0;
      const minC = dir[1] < 0 ? word.length - 1 : 0;
      const maxR = gridSize - (dir[0] !== 0 ? word.length : 1);
      const maxC = gridSize - (dir[1] !== 0 ? word.length : 1);
      if (minR > maxR || minC > maxC) continue;
      const startR = minR + Math.floor(Math.random() * (maxR - minR + 1));
      const startC = minC + Math.floor(Math.random() * (maxC - minC + 1));
      let ok = true;
      const cells = [];
      for (let i = 0; i < word.length; i++) {
        const r = startR + dir[0] * i, c = startC + dir[1] * i;
        if (r < 0 || r >= gridSize || c < 0 || c >= gridSize) { ok = false; break; }
        if (grid[r][c] !== "" && grid[r][c] !== word[i]) { ok = false; break; }
        cells.push([r, c]);
      }
      if (!ok) continue;
      for (let i = 0; i < word.length; i++) grid[cells[i][0]][cells[i][1]] = word[i];
      placed.push(word);
      placements.push({ word, cells });
      didPlace = true;
    }
  }
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (let r = 0; r < gridSize; r++)
    for (let c = 0; c < gridSize; c++)
      if (grid[r][c] === "") grid[r][c] = letters[Math.floor(Math.random() * 26)];
  return { grid, words: placed, placements, gridSize };
}

function getSelectionCells(start, end) {
  if (!start || !end) return [];
  const dr = end[0] - start[0], dc = end[1] - start[1];
  const absDr = Math.abs(dr), absDc = Math.abs(dc);
  let stepR = 0, stepC = 0, len = 0;
  if (absDr === 0 && absDc === 0) return [[start[0], start[1]]];
  else if (absDr === 0) { stepC = dc > 0 ? 1 : -1; len = absDc; }
  else if (absDc === 0) { stepR = dr > 0 ? 1 : -1; len = absDr; }
  else if (absDr === absDc) { stepR = dr > 0 ? 1 : -1; stepC = dc > 0 ? 1 : -1; len = absDr; }
  else if (absDr > absDc) { stepR = dr > 0 ? 1 : -1; len = absDr; }
  else { stepC = dc > 0 ? 1 : -1; len = absDc; }
  const cells = [];
  for (let i = 0; i <= len; i++) cells.push([start[0] + stepR * i, start[1] + stepC * i]);
  return cells;
}

function hexToRgba(hex, a) {
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${a})`;
}

function lum(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

// ─── Canvas drawing helpers ───

function drawPuzzlePage(ctx, puzzle, bg, fg, offsetY, totalW, showWords) {
  const gs = puzzle.gridSize;
  const cellPx = 44;
  const pad = 48;
  const gridPx = gs * cellPx;
  const titleH = 60;
  const fgDim = hexToRgba(fg, 0.35);
  const fgMid = hexToRgba(fg, 0.6);
  const gridLine = hexToRgba(fg, 0.1);

  let wordBlockH = 24; // just bottom padding when no words
  const wordCols = gs <= 12 ? 2 : gs <= 16 ? 3 : 4;
  const wordFs = 16;
  const wordLh = wordFs + 10;
  const sorted = [...puzzle.words].sort();

  if (showWords) {
    const wordRows = Math.ceil(sorted.length / wordCols);
    wordBlockH = wordRows * wordLh + 48;
  }

  const pageH = titleH + gridPx + wordBlockH + pad * 2;

  // Background
  ctx.fillStyle = bg;
  ctx.fillRect(0, offsetY, totalW, pageH);

  // Title
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#e63946";
  ctx.font = "bold 11px sans-serif";
  ctx.fillText("RED RUMPUS GAMES", totalW / 2, offsetY + pad - 8);
  ctx.fillStyle = fg;
  ctx.font = "bold 22px sans-serif";
  ctx.fillText("Board Game Word Search", totalW / 2, offsetY + pad + 18);
  ctx.fillStyle = fgDim;
  ctx.font = "12px monospace";
  ctx.fillText(`${gs}×${gs}  ·  ${sorted.length} words`, totalW / 2, offsetY + pad + 38);

  const gx = pad, gy = offsetY + pad + titleH;

  // Grid border
  ctx.fillStyle = gridLine;
  ctx.beginPath();
  ctx.roundRect(gx - 3, gy - 3, gridPx + 6, gridPx + 6, 8);
  ctx.fill();

  // Cells
  const lfs = Math.max(14, Math.min(18, 260 / gs));
  for (let r = 0; r < gs; r++) {
    for (let c = 0; c < gs; c++) {
      const x = gx + c * cellPx, y = gy + r * cellPx;
      ctx.fillStyle = bg;
      ctx.fillRect(x + 0.5, y + 0.5, cellPx - 1, cellPx - 1);
      ctx.strokeStyle = gridLine;
      ctx.lineWidth = 0.5;
      ctx.strokeRect(x + 0.5, y + 0.5, cellPx - 1, cellPx - 1);
      ctx.fillStyle = fg;
      ctx.font = `bold ${lfs}px monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(puzzle.grid[r][c], x + cellPx / 2, y + cellPx / 2 + 1);
    }
  }

  // Word list (only if showWords)
  if (showWords) {
    const wlY = gy + gridPx + 36;
    ctx.fillStyle = fgDim;
    ctx.font = "bold 10px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("WORDS TO FIND", totalW / 2, wlY);

    const colW = gridPx / wordCols;
    ctx.font = `bold ${wordFs}px monospace`;
    ctx.textAlign = "left";
    sorted.forEach((word, i) => {
      const col = i % wordCols, row = Math.floor(i / wordCols);
      const wx = gx + col * colW + 12, wy = wlY + 22 + row * wordLh;
      ctx.fillStyle = fgMid;
      ctx.beginPath();
      ctx.arc(wx, wy + wordFs / 2 - 1, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = fg;
      ctx.fillText(word, wx + 12, wy + wordFs - 2);
    });
  }

  return pageH;
}

function drawAnswerPage(ctx, puzzle, bg, fg, offsetY, totalW) {
  const pad = 48;
  const sorted = [...puzzle.words].sort();
  const cols = sorted.length <= 8 ? 2 : sorted.length <= 14 ? 3 : 4;
  const fs = 18;
  const lh = fs + 14;
  const rows = Math.ceil(sorted.length / cols);
  const listW = cols * 160;
  const titleH = 80;
  const listH = rows * lh + 20;
  const pageH = titleH + listH + pad * 2;

  ctx.fillStyle = bg;
  ctx.fillRect(0, offsetY, totalW, pageH);

  // Title
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#e63946";
  ctx.font = "bold 11px sans-serif";
  ctx.fillText("RED RUMPUS GAMES", totalW / 2, offsetY + pad - 4);
  ctx.fillStyle = fg;
  ctx.font = "bold 20px sans-serif";
  ctx.fillText("Answer Key", totalW / 2, offsetY + pad + 22);
  ctx.fillStyle = hexToRgba(fg, 0.35);
  ctx.font = "12px monospace";
  ctx.fillText(`${puzzle.gridSize}×${puzzle.gridSize}  ·  ${sorted.length} words`, totalW / 2, offsetY + pad + 42);

  // Divider
  const divY = offsetY + titleH + pad - 8;
  ctx.strokeStyle = hexToRgba(fg, 0.15);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, divY);
  ctx.lineTo(totalW - pad, divY);
  ctx.stroke();

  // Words in columns
  const startX = (totalW - Math.min(listW, totalW - pad * 2)) / 2;
  const colW = Math.min(160, (totalW - pad * 2) / cols);
  const startY = divY + 24;
  ctx.textAlign = "left";
  sorted.forEach((word, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    const wx = startX + col * colW;
    const wy = startY + row * lh;
    ctx.fillStyle = fg;
    ctx.font = `bold ${fs}px monospace`;
    ctx.fillText(word, wx + 18, wy + fs - 2);
    // bullet
    ctx.fillStyle = "#e63946";
    ctx.beginPath();
    ctx.arc(wx + 6, wy + fs / 2, 4, 0, Math.PI * 2);
    ctx.fill();
  });

  return pageH;
}

// ─── Component ───

export default function WordSearch() {
  const [gridConfig, setGridConfig] = useState(SIZE_OPTIONS[2]);
  const [puzzle, setPuzzle] = useState(null);
  const [foundWords, setFoundWords] = useState([]);
  const [selecting, setSelecting] = useState(false);
  const [selStart, setSelStart] = useState(null);
  const [selEnd, setSelEnd] = useState(null);
  const [foundCells, setFoundCells] = useState([]);
  const [shake, setShake] = useState(false);
  const [lastFound, setLastFound] = useState(null);
  const [timer, setTimer] = useState(0);
  const [running, setRunning] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [openMenu, setOpenMenu] = useState(null); // "size" | "export" | null
  const [bgColor, setBgColor] = useState("#ffffff");
  const [fgColor, setFgColor] = useState("#1a1a1a");
  const [showColors, setShowColors] = useState(false);
  const gridRef = useRef(null);

  const closeMenus = () => setOpenMenu(null);

  const startGame = useCallback((config) => {
    setPuzzle(generatePuzzle(config.size, config.words));
    setFoundWords([]); setFoundCells([]);
    setSelecting(false); setSelStart(null); setSelEnd(null);
    setShake(false); setLastFound(null);
    setTimer(0); setRunning(true); setCompleted(false);
    setOpenMenu(null);
  }, []);

  const newGame = useCallback(() => startGame(gridConfig), [startGame, gridConfig]);
  useEffect(() => { startGame(gridConfig); }, []);

  useEffect(() => {
    if (!running || completed) return;
    const id = setInterval(() => setTimer(t => t + 1), 1000);
    return () => clearInterval(id);
  }, [running, completed]);

  useEffect(() => {
    if (puzzle && foundWords.length === puzzle.words.length && puzzle.words.length > 0) {
      setCompleted(true); setRunning(false);
    }
  }, [foundWords, puzzle]);

  const currentGridSize = puzzle ? puzzle.gridSize : gridConfig.size;

  const getCellFromEvent = (e) => {
    if (!gridRef.current) return null;
    const rect = gridRef.current.getBoundingClientRect();
    const cs = rect.width / currentGridSize;
    const t = e.touches ? e.touches[0] : e;
    const c = Math.floor((t.clientX - rect.left) / cs);
    const r = Math.floor((t.clientY - rect.top) / cs);
    if (r < 0 || r >= currentGridSize || c < 0 || c >= currentGridSize) return null;
    return [r, c];
  };

  const handlePointerDown = (e) => { e.preventDefault(); const cell = getCellFromEvent(e); if (cell) { setSelecting(true); setSelStart(cell); setSelEnd(cell); } };
  const handlePointerMove = (e) => { if (!selecting) return; e.preventDefault(); const cell = getCellFromEvent(e); if (cell) setSelEnd(cell); };
  const handlePointerUp = () => {
    if (!selecting || !puzzle) { setSelecting(false); return; }
    const cells = getSelectionCells(selStart, selEnd);
    const sel = cells.map(([r, c]) => puzzle.grid[r][c]).join("");
    const rev = [...sel].reverse().join("");
    const match = puzzle.placements.find(p => !foundWords.includes(p.word) && (p.word === sel || p.word === rev) && p.cells.length === cells.length);
    if (match) {
      const ci = foundWords.length % FOUND_COLORS.length;
      setFoundWords(prev => [...prev, match.word]);
      setFoundCells(prev => [...prev, { cells: match.cells, color: FOUND_COLORS[ci] }]);
      setLastFound(match.word);
      setTimeout(() => setLastFound(null), 1200);
    } else if (cells.length > 1) { setShake(true); setTimeout(() => setShake(false), 400); }
    setSelecting(false); setSelStart(null); setSelEnd(null);
  };

  const activeCells = selecting ? getSelectionCells(selStart, selEnd) : [];
  const isCellInSel = (r, c) => activeCells.some(([sr, sc]) => sr === r && sc === c);
  const getCellFoundColor = (r, c) => { for (const f of foundCells) { if (f.cells.some(([fr, fc]) => fr === r && fc === c)) return f.color; } return null; };
  const fmtTime = (s) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;

  const exportImage = useCallback((mode) => {
    if (!puzzle) return;
    closeMenus();
    const gs = puzzle.gridSize;
    const cellPx = 44;
    const pad = 48;
    const gridPx = gs * cellPx;
    const totalW = gridPx + pad * 2;

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");

    const measureAndDraw = (drawFn) => {
      // Measure pass
      canvas.width = totalW * 2; canvas.height = 4;
      ctx.scale(2, 2);
      const h = drawFn(0);
      ctx.resetTransform();
      // Real pass
      canvas.width = totalW * 2; canvas.height = h * 2;
      ctx.scale(2, 2);
      drawFn(0);
      return h;
    };

    if (mode === "puzzle") {
      // Grid only, no word list
      measureAndDraw((y) => drawPuzzlePage(ctx, puzzle, bgColor, fgColor, y, totalW, false));
    } else if (mode === "puzzlewords") {
      // Grid + words to find
      measureAndDraw((y) => drawPuzzlePage(ctx, puzzle, bgColor, fgColor, y, totalW, true));
    } else if (mode === "answer") {
      // Answer list only
      measureAndDraw((y) => drawAnswerPage(ctx, puzzle, bgColor, fgColor, y, totalW));
    } else {
      // Both: grid (no words) + answer list
      canvas.width = totalW * 2; canvas.height = 4;
      ctx.scale(2, 2);
      const ph = drawPuzzlePage(ctx, puzzle, bgColor, fgColor, 0, totalW, false);
      ctx.resetTransform();
      canvas.width = totalW * 2; canvas.height = 4;
      ctx.scale(2, 2);
      const ah = drawAnswerPage(ctx, puzzle, bgColor, fgColor, 0, totalW);
      ctx.resetTransform();
      const sep = 24;
      const totalH = ph + sep + ah;
      canvas.width = totalW * 2; canvas.height = totalH * 2;
      ctx.scale(2, 2);
      drawPuzzlePage(ctx, puzzle, bgColor, fgColor, 0, totalW, false);
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, ph, totalW, sep);
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = hexToRgba(fgColor, 0.2);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad, ph + sep / 2);
      ctx.lineTo(totalW - pad, ph + sep / 2);
      ctx.stroke();
      ctx.setLineDash([]);
      drawAnswerPage(ctx, puzzle, bgColor, fgColor, ph + sep, totalW);
    }

    canvas.toBlob((blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `wordsearch-${gs}x${gs}-${mode}.png`;
      a.click();
      URL.revokeObjectURL(url);
    }, "image/png");
  }, [puzzle, bgColor, fgColor]);

  if (!puzzle) return null;

  const fontClamp = currentGridSize <= 12 ? "clamp(12px, 3.2vw, 18px)" : currentGridSize <= 16 ? "clamp(10px, 2.6vw, 15px)" : "clamp(9px, 2vw, 13px)";
  const cellDim = hexToRgba(fgColor, 0.55);

  // Toolbar button style helper
  const tbs = (extra) => ({
    padding: "7px 10px", background: "#1c1917", border: "1px solid #292524",
    borderRadius: "8px", color: "#d6d3d1", fontSize: "12px", fontWeight: 700,
    cursor: "pointer", fontFamily: "'Space Mono', monospace",
    display: "flex", alignItems: "center", gap: "5px",
    transition: "background 0.15s", whiteSpace: "nowrap", ...extra,
  });

  return (
    <div style={{
      minHeight: "100vh", background: "#0c0a09",
      fontFamily: "'JetBrains Mono', 'Fira Code', 'SF Mono', monospace",
      color: "#fafaf9", display: "flex", flexDirection: "column", alignItems: "center",
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&family=Syne:wght@700;800&display=swap');
        @keyframes shake { 0%,100%{transform:translateX(0)} 25%{transform:translateX(-4px)} 75%{transform:translateX(4px)} }
        @keyframes popIn { 0%{transform:scale(.6);opacity:0} 50%{transform:scale(1.15)} 100%{transform:scale(1);opacity:1} }
        @keyframes confetti { 0%{transform:translateY(0) rotate(0);opacity:1} 100%{transform:translateY(-80px) rotate(720deg);opacity:0} }
        @keyframes slideUp { from{transform:translateY(20px);opacity:0} to{transform:translateY(0);opacity:1} }
        @keyframes fadeIn { from{opacity:0;transform:translateY(-4px)} to{opacity:1;transform:translateY(0)} }
        .gc:hover { filter: brightness(1.1); }
        .tbtn:hover { background: #292524 !important; }
        .dd-item:hover { background: #292524 !important; }
        input[type="color"] {
          -webkit-appearance: none; border: none; padding: 0; cursor: pointer;
          width: 28px; height: 28px; border-radius: 6px; overflow: hidden;
          border: 2px solid #44403c; flex-shrink: 0;
        }
        input[type="color"]::-webkit-color-swatch-wrapper { padding: 0; }
        input[type="color"]::-webkit-color-swatch { border: none; border-radius: 4px; }
        * { box-sizing: border-box; }
      `}</style>

      {/* Subtle bg texture */}
      <div style={{ position: "fixed", inset: 0, opacity: 0.025, backgroundImage: "linear-gradient(rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.5) 1px, transparent 1px)", backgroundSize: "40px 40px", pointerEvents: "none" }} />

      {/* ── HEADER ── */}
      <div style={{ width: "100%", padding: "16px 16px 10px", textAlign: "center", background: "linear-gradient(180deg, #1c1917 0%, #0c0a09 100%)", borderBottom: "1px solid #292524", position: "relative", flexShrink: 0 }}>
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "2px", background: "linear-gradient(90deg, transparent, #e63946, #f4a261, #2a9d8f, transparent)" }} />
        <div style={{ fontFamily: "'Syne', sans-serif", fontSize: "10px", letterSpacing: "5px", color: "#e63946", fontWeight: 800, textTransform: "uppercase", marginBottom: "3px" }}>Red Rumpus Games</div>
        <h1 style={{ fontFamily: "'Syne', sans-serif", fontSize: "clamp(18px, 4.5vw, 26px)", fontWeight: 800, margin: "0 0 3px", letterSpacing: "-0.5px", background: "linear-gradient(135deg, #fafaf9, #a8a29e)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>Board Game Word Search</h1>
        <p style={{ fontSize: "11px", color: "#78716c", margin: 0, letterSpacing: "1px" }}>Find {puzzle.words.length} hidden board game names</p>
      </div>

      {/* ── TOOLBAR ── */}
      <div style={{ display: "flex", gap: "6px", padding: "10px 12px", justifyContent: "center", alignItems: "center", width: "100%", borderBottom: "1px solid #1c1917", flexWrap: "wrap", flexShrink: 0 }}>
        {/* Timer */}
        <div style={tbs()}>
          <span style={{ fontSize: "12px" }}>🕐</span>
          <span style={{ minWidth: "36px" }}>{fmtTime(timer)}</span>
        </div>
        {/* Score */}
        <div style={tbs({ color: foundWords.length === puzzle.words.length ? "#06d6a0" : "#d6d3d1" })}>
          <span style={{ fontSize: "12px" }}>🎯</span>
          {foundWords.length}/{puzzle.words.length}
        </div>

        {/* Size dropdown */}
        <div style={{ position: "relative" }}>
          <button className="tbtn" onClick={() => setOpenMenu(openMenu === "size" ? null : "size")} style={tbs()}>
            📐 {gridConfig.label}
            <span style={{ fontSize: "9px", color: "#78716c", transform: openMenu === "size" ? "rotate(180deg)" : "", transition: "transform .2s", display: "inline-block" }}>▾</span>
          </button>
          {openMenu === "size" && (
            <div style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, background: "#1c1917", border: "1px solid #292524", borderRadius: "10px", padding: "4px", zIndex: 70, minWidth: "200px", animation: "fadeIn .12s ease-out", boxShadow: "0 10px 30px rgba(0,0,0,.6)" }}>
              {SIZE_OPTIONS.map(opt => {
                const active = gridConfig.size === opt.size;
                return (
                  <button key={opt.size} className="dd-item" onClick={() => { setGridConfig(opt); startGame(opt); }} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "9px 12px", background: active ? "rgba(230,57,70,0.1)" : "transparent", border: active ? "1px solid rgba(230,57,70,.2)" : "1px solid transparent", borderRadius: "7px", cursor: "pointer", transition: "all .12s", marginBottom: "1px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span style={{ fontFamily: "'Space Mono', monospace", fontSize: "12px", fontWeight: 700, color: active ? "#e63946" : "#d6d3d1" }}>{opt.label}</span>
                      <span style={{ fontSize: "10px", color: "#78716c", fontFamily: "'Space Mono', monospace" }}>{opt.words} words</span>
                    </div>
                    <span style={{ fontSize: "9px", fontWeight: 700, letterSpacing: "1px", fontFamily: "'Syne', sans-serif", color: active ? "#e63946" : "#57534e", textTransform: "uppercase" }}>{opt.tag}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Colors */}
        <button className="tbtn" onClick={() => { setShowColors(v => !v); closeMenus(); }} style={tbs({ background: showColors ? "#292524" : "#1c1917" })}>🎨</button>

        {/* New */}
        <button className="tbtn" onClick={newGame} style={tbs({ background: "#292524", border: "1px solid #44403c" })}>NEW</button>

        {/* Export dropdown */}
        <div style={{ position: "relative" }}>
          <button className="tbtn" onClick={() => setOpenMenu(openMenu === "export" ? null : "export")} style={tbs({ background: "#292524", border: "1px solid #44403c" })}>
            📷 EXPORT
            <span style={{ fontSize: "9px", color: "#78716c", transform: openMenu === "export" ? "rotate(180deg)" : "", transition: "transform .2s", display: "inline-block" }}>▾</span>
          </button>
          {openMenu === "export" && (
            <div style={{ position: "absolute", top: "calc(100% + 4px)", right: 0, background: "#1c1917", border: "1px solid #292524", borderRadius: "10px", padding: "4px", zIndex: 70, minWidth: "210px", animation: "fadeIn .12s ease-out", boxShadow: "0 10px 30px rgba(0,0,0,.6)" }}>
              {[
                { mode: "puzzle", label: "Puzzle Only", icon: "🧩" },
                { mode: "puzzlewords", label: "Puzzle + Words", icon: "📝" },
                { mode: "answer", label: "Answers Only", icon: "🔑" },
                { mode: "both", label: "Puzzle + Answers", icon: "📄" },
              ].map(opt => (
                <button key={opt.mode} className="dd-item" onClick={() => exportImage(opt.mode)} style={{ display: "flex", alignItems: "center", gap: "8px", width: "100%", padding: "9px 12px", background: "transparent", border: "1px solid transparent", borderRadius: "7px", cursor: "pointer", transition: "all .12s", marginBottom: "1px" }}>
                  <span style={{ fontSize: "14px" }}>{opt.icon}</span>
                  <span style={{ fontFamily: "'Space Mono', monospace", fontSize: "12px", fontWeight: 700, color: "#d6d3d1" }}>{opt.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── COLOR PICKER BAR ── */}
      {showColors && (
        <div style={{ display: "flex", gap: "12px", padding: "10px 16px", justifyContent: "center", alignItems: "center", width: "100%", borderBottom: "1px solid #1c1917", background: "#141414", animation: "fadeIn .12s ease-out", flexWrap: "wrap", flexShrink: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span style={{ fontFamily: "'Space Mono', monospace", fontSize: "10px", fontWeight: 700, color: "#78716c", textTransform: "uppercase", letterSpacing: "1px" }}>BG</span>
            <input type="color" value={bgColor} onChange={e => setBgColor(e.target.value)} />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span style={{ fontFamily: "'Space Mono', monospace", fontSize: "10px", fontWeight: 700, color: "#78716c", textTransform: "uppercase", letterSpacing: "1px" }}>Text</span>
            <input type="color" value={fgColor} onChange={e => setFgColor(e.target.value)} />
          </div>
          <div style={{ width: "1px", height: "20px", background: "#292524", flexShrink: 0 }} />
          <div style={{ display: "flex", gap: "5px", alignItems: "center", flexWrap: "wrap" }}>
            {COLOR_PRESETS.map(p => (
              <button key={p.label} onClick={() => { setBgColor(p.bg); setFgColor(p.fg); }} title={p.label} style={{
                width: "22px", height: "22px", borderRadius: "5px", cursor: "pointer", flexShrink: 0,
                border: bgColor === p.bg && fgColor === p.fg ? "2px solid #e63946" : "2px solid #44403c",
                background: `linear-gradient(135deg, ${p.bg} 50%, ${p.fg} 50%)`,
                transition: "border-color .15s",
              }} />
            ))}
          </div>
        </div>
      )}

      {/* Click-away */}
      {openMenu && <div onClick={closeMenus} style={{ position: "fixed", inset: 0, zIndex: 65 }} />}

      {/* Found word flash */}
      {lastFound && (
        <div style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", fontFamily: "'Syne', sans-serif", fontSize: "28px", fontWeight: 800, color: "#06d6a0", zIndex: 50, textShadow: "0 0 40px rgba(6,214,160,.5)", animation: "popIn .4s ease-out, confetti 1.2s ease-out forwards", pointerEvents: "none" }}>
          {lastFound}!
        </div>
      )}

      {/* Completion */}
      {completed && (
        <div style={{ position: "fixed", inset: 0, zIndex: 90, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,.6)", padding: "20px" }}>
          <div style={{ background: "#0c0a09", border: "2px solid #06d6a0", borderRadius: "20px", padding: "28px 32px", textAlign: "center", animation: "slideUp .5s ease-out", boxShadow: "0 0 80px rgba(6,214,160,.2)", maxWidth: "340px", width: "100%" }}>
            <div style={{ fontSize: "36px", marginBottom: "10px" }}>🏆</div>
            <div style={{ fontFamily: "'Syne', sans-serif", fontSize: "20px", fontWeight: 800, color: "#06d6a0", marginBottom: "4px" }}>ALL FOUND!</div>
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "12px", color: "#78716c", marginBottom: "4px" }}>{gridConfig.label} · {gridConfig.tag}</div>
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: "26px", fontWeight: 700, color: "#fafaf9", marginBottom: "14px" }}>{fmtTime(timer)}</div>
            <div style={{ display: "flex", gap: "8px", justifyContent: "center", flexWrap: "wrap" }}>
              <button onClick={newGame} style={{ padding: "9px 20px", background: "#06d6a0", border: "none", borderRadius: "10px", color: "#0c0a09", fontSize: "13px", fontWeight: 700, cursor: "pointer", fontFamily: "'Syne', sans-serif", letterSpacing: "1px" }}>PLAY AGAIN</button>
              {gridConfig.size < 20 && (
                <button onClick={() => { const ni = SIZE_OPTIONS.findIndex(o => o.size === gridConfig.size) + 1; if (ni < SIZE_OPTIONS.length) { const n = SIZE_OPTIONS[ni]; setGridConfig(n); startGame(n); } }} style={{ padding: "9px 20px", background: "transparent", border: "2px solid #06d6a0", borderRadius: "10px", color: "#06d6a0", fontSize: "13px", fontWeight: 700, cursor: "pointer", fontFamily: "'Syne', sans-serif", letterSpacing: "1px" }}>SIZE UP →</button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── MAIN CONTENT ── */}
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "16px", padding: "16px", width: "100%", maxWidth: "920px", flex: 1 }}>

        {/* Grid */}
        <div style={{ flex: "1 1 300px", maxWidth: "560px", minWidth: 0, animation: shake ? "shake .3s ease" : "none" }}>
          <div
            ref={gridRef}
            onMouseDown={handlePointerDown}
            onMouseMove={handlePointerMove}
            onMouseUp={handlePointerUp}
            onMouseLeave={handlePointerUp}
            onTouchStart={handlePointerDown}
            onTouchMove={handlePointerMove}
            onTouchEnd={handlePointerUp}
            style={{
              display: "grid",
              gridTemplateColumns: `repeat(${currentGridSize}, 1fr)`,
              gap: "1px",
              background: hexToRgba(fgColor, 0.12),
              borderRadius: "10px",
              overflow: "hidden",
              border: `2px solid ${hexToRgba(fgColor, 0.15)}`,
              userSelect: "none",
              touchAction: "none",
              aspectRatio: "1",
              width: "100%",
            }}
          >
            {puzzle.grid.map((row, r) =>
              row.map((letter, c) => {
                const fc = getCellFoundColor(r, c);
                const inSel = isCellInSel(r, c);
                return (
                  <div key={`${r}-${c}`} className="gc" style={{
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontFamily: "'Space Mono', monospace", fontSize: fontClamp, fontWeight: 700,
                    color: fc ? "#fff" : inSel ? "#fafaf9" : cellDim,
                    background: fc ? `${fc}cc` : inSel ? "rgba(230,57,70,.35)" : bgColor,
                    transition: "background .1s, color .1s",
                    cursor: "crosshair", aspectRatio: "1", position: "relative",
                  }}>
                    {letter}
                    {fc && <div style={{ position: "absolute", inset: 0, background: `radial-gradient(circle, ${fc}20, transparent)` }} />}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Word list */}
        <div style={{ flex: "1 1 180px", maxWidth: "260px", minWidth: "160px" }}>
          <div style={{ background: "#1c1917", borderRadius: "10px", border: "1px solid #292524", padding: "14px" }}>
            <div style={{ fontSize: "10px", fontWeight: 700, color: "#78716c", textTransform: "uppercase", letterSpacing: "2px", marginBottom: "12px", fontFamily: "'Space Mono', monospace" }}>Words to Find</div>
            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              {puzzle.words.map((word) => {
                const isFound = foundWords.includes(word);
                const ci = foundWords.indexOf(word);
                const color = ci >= 0 ? FOUND_COLORS[ci % FOUND_COLORS.length] : null;
                return (
                  <div key={word} style={{
                    display: "flex", alignItems: "center", gap: "7px",
                    padding: "5px 8px", borderRadius: "5px",
                    background: isFound ? `${color}15` : "transparent",
                    border: isFound ? `1px solid ${color}30` : "1px solid transparent",
                    transition: "all .3s",
                    animation: isFound && lastFound === word ? "popIn .3s ease-out" : "none",
                  }}>
                    <div style={{ width: "7px", height: "7px", borderRadius: "50%", flexShrink: 0, background: isFound ? color : "#292524", border: isFound ? "none" : "1px solid #44403c", transition: "all .3s" }} />
                    <span style={{ fontFamily: "'Space Mono', monospace", fontSize: "11px", fontWeight: 700, color: isFound ? color : "#a8a29e", textDecoration: isFound ? "line-through" : "none", letterSpacing: "1.5px", transition: "all .3s" }}>{word}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Help */}
      <div style={{ padding: "6px 16px 16px", textAlign: "center", fontSize: "10px", color: "#57534e", letterSpacing: ".5px", fontFamily: "'Space Mono', monospace", flexShrink: 0 }}>
        Click &amp; drag across letters · horizontal, vertical, or diagonal
      </div>
    </div>
  );
}