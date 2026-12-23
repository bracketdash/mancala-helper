const M = window.Mancala;
const STORAGE_KEY = "mancalahelper", FLIP_KEY = "mancalahelper-flipped";

const containerEl = document.querySelector(".ps-container");
const statusEl = document.getElementById("status");
const hintEl = document.getElementById("hint");
const flipEl = document.getElementById("flip");
const undoEl = document.getElementById("undo");
const turnEl = document.getElementById("switch-turn");
const editEl = document.getElementById("edit");
const clearEl = document.getElementById("clear");
const stonesEl = document.getElementById("stones");
const stonesLabel = document.getElementById("stones-label");
const stonesOut = document.getElementById("stones-count");
const fewerEl = document.getElementById("fewer");
const moreEl = document.getElementById("more");
const boardEl = document.querySelector(".board"), pocketsEl = document.querySelector(".smol-pockets");
const rows = [...document.querySelectorAll(".board .row")];
const pits = rows.map((row) => [...row.children]);
const stores = [...document.querySelectorAll(".board .big-pocket")];

let settingAt = null; // the pit or store being set while the board is being edited
let flipped = false; // is the board turned around, for someone sitting on the other side?
let scores = null;  // MinnieMax's scored moves for the board shown, once they're in
let played = null;  // the pit just tapped, for animate()
let seen = null;    // the last step drawn, so only a new move is animated
let showing = null; // the board partway through the last move, while its stones are still being sown
let sowTimer = 0;
let moving = [];     // the pits lit up as their stones land

// The move behind each board MinnieMax could go to next. Several moves can make the same board, so the
// board alone doesn't always say which one it played.
const madeBy = new WeakMap();

/* ---------- the position ---------- */

/** What the board shows: the game, or the board being edited. */
const shown = (minnie) => minnie.editing || minnie.getState();

/** Bottom or Top, whichever side of the screen a player is on: turning the board around swaps them. */
const sideOf = (player) => M.NAMES[flipped ? M.other(player) : player];
const sideOfRow = (r) => sideOf(M.rowOf(1) === r ? 1 : 2);

/** A pit's or store's name: [row, column], or ["big", 0 | 1] for a store. Pits count from the left. */
const nameOf = ([r, c]) => (r === "big" ? `${sideOfRow(c)} store` : `${sideOfRow(r)} pit ${flipped ? M.PITS - c : c + 1}`);
const stonesIn = (state, [r, c]) => (r === "big" ? state.bigPockets[c] : state.smolPockets[r][c]);
const plural = (n) => `${n} ${n === 1 ? "stone" : "stones"}`;
const same = (a, b) => !!a && !!b && a[0] === b[0] && a[1] === b[1];

/* ---------- which way up ---------- */

/** Show the board from the first player's side (false) or the second's (true). */
function turnAround(way) {
  flipped = way;
  const turn = (list) => (flipped ? list.slice().reverse() : list);
  rows.forEach((row, r) => row.append(...turn(pits[r])));
  pocketsEl.append(...turn(rows));
  boardEl.append(...turn([stores[0], pocketsEl, stores[1]]));
}

/* ---------- drawing ---------- */

function render(minnie) {
  const { state, player } = shown(minnie);
  const over = !minnie.editing && M.isOver(state);
  const aiTurn = minnie.isAiTurn(); // MinnieMax is choosing its own move
  const best = !minnie.editing && !over && scores ? scores[0].move : null;
  const counts = showing || state; // the stones to draw: the labels always give the real board

  // Whose turn it is, by row: "one" is the bottom row.
  containerEl.classList.toggle("one", (player === 1) !== flipped);
  containerEl.classList.toggle("two", (player === 2) !== flipped);
  containerEl.classList.toggle("ai-turn", aiTurn);
  containerEl.classList.toggle("editing", !!minnie.editing);

  const last = minnie.editing ? [] : M.lastMoves(minnie.history);

  stores.forEach((el, c) => {
    const n = state.bigPockets[c];
    el.textContent = counts.bigPockets[c];
    el.disabled = !minnie.editing; // a store is only tapped to set it by hand
    el.classList.toggle("picked", !!minnie.editing && same(settingAt, ["big", c]));
    el.setAttribute("aria-label", `${nameOf(["big", c])}: ${plural(n)}` + (minnie.editing ? ", tap to set" : ""));
  });
  state.smolPockets.forEach((row, r) => row.forEach((n, c) => {
    const pit = pits[r][c];
    pit.textContent = counts.smolPockets[r][c];
    pit.classList.toggle("empty", n === 0); // an empty pit can't be played
    const sown = last.some((at) => same(at, [r, c]));
    pit.classList.toggle("last", sown);
    pit.classList.toggle("suggested", same(best, [r, c]));
    pit.classList.toggle("picked", !!minnie.editing && same(settingAt, [r, c]));
    pit.setAttribute("aria-label", `${nameOf([r, c])}: ${plural(n)}` + (sown ? ", sown last turn" : "") + (minnie.editing ? ", tap to set" : same(best, [r, c]) ? ", best move" : ""));
  }));

  stonesEl.hidden = !minnie.editing;
  if (minnie.editing) {
    const n = stonesIn(state, settingAt);
    stonesLabel.textContent = nameOf(settingAt);
    stonesOut.textContent = n;
    fewerEl.disabled = n === 0;
    moreEl.disabled = n >= M.most(state, settingAt);
  }

  statusEl.classList.toggle("is-over", over);
  if (over) {
    // The end: every stone is in a store, so say who won.
    const [top, bottom] = flipped ? state.bigPockets.slice().reverse() : state.bigPockets;
    statusEl.textContent =
      bottom === top ? `It's a draw, ${bottom} each.`
        : bottom > top ? `Bottom player wins, ${bottom} to ${top}!`
          : `Top player wins, ${top} to ${bottom}!`;
  } else {
    statusEl.textContent = `${sideOf(player)} player to move`;
  }
  hintEl.textContent = hintText(minnie, state, player, over, aiTurn);
  undoEl.disabled = !minnie.canUndo();
  turnEl.textContent = sideOf(M.other(player)) + "'s turn instead";
  turnEl.disabled = aiTurn;
  editEl.textContent = minnie.editing ? "Done" : "Edit board";
  editEl.disabled = aiTurn;
  editEl.classList.toggle("ps-btn--primary", !!minnie.editing);
  clearEl.hidden = !minnie.editing;
}

/** What else the best move does: another turn, or a capture. */
function moveNote(state, player, move) {
  const next = M.getNextState(state, player, move);
  if (M.isOver(next.state)) return "";
  if (next.player === player) return " It ends in your store, so you go again.";
  const myRow = M.rowOf(player);
  const [r, c] = M.landing(state, move, myRow);
  // A stone landing on your side always stays there, unless it captured the pit across.
  if (r === myRow && next.state.smolPockets[r][c] === 0) return " It lands in an empty pit of yours and takes the stones across.";
  return "";
}

function hintText(minnie, state, player, over, aiTurn) {
  if (minnie.editing) return "Tap a pit or store, then set its stones with − and +. Tap Done when the board matches yours.";
  if (over) return "Undo a move, edit the board or start a new game.";
  if (aiTurn) return `MinnieMax is choosing the ${sideOf(player).toLowerCase()} player's move…`;
  if (!minnie.shouldShowBestMove()) return "Your move: tap one of your pits to sow its stones.";
  if (!scores) return "Thinking…";
  const { move, depth } = scores[0];
  return `Best move, looking ${depth} ${depth === 1 ? "move" : "moves"} ahead: the highlighted pit.` + moveNote(state, player, move);
}

/* ---------- showing a move happen ---------- */

/** How many times normal speed to play: the switch in the header (speed.js, shared by all the apps). */
const rate = () => window.AnimationSpeed?.rate() ?? 1;

/** Stop what's playing: the board is up to date already, so it's just drawn as it is. */
function stopMoving() {
  clearTimeout(sowTimer);
  showing = null;
  moving.forEach((a) => a.cancel());
  moving = [];
}

/**
 * Show the last move happening: the stones are picked up and dropped one pit at a time, then any
 * capture. The game itself is already up to date; only the numbers drawn catch up with it.
 * Only for a new move, not for Undo, editing or a reload.
 */
function startSowing(minnie) {
  const { history } = minnie;
  const now = history[history.length - 1], before = history[history.length - 2];
  if (now === seen) return; // only a setting changed
  const isNew = !!before && before === seen, mine = played;
  seen = now;
  played = null;
  stopMoving();
  if (!isNew || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const move = mine || madeBy.get(now.state) || M.lastMoves(history)[0];
  if (!move) return; // the board was edited, or the turn handed over
  const steps = M.sowing(before.state, before.player, move);
  const pace = Math.min(200, 2200 / steps.length) / rate(); // a big handful goes quicker
  minnie.minMoveTime = pace * steps.length + 500 / rate(); // MinnieMax's next move waits for it
  const tick = (k) => {
    showing = k < steps.length - 1 ? steps[k].state : null;
    render(minnie);
    for (const [r, c] of steps[k].at) {
      moving.push((r === "big" ? stores[c] : pits[r][c]).animate(
        [{ transform: k ? "scale(1.16)" : "scale(0.86)", backgroundColor: "var(--ps-piece-yellow)", color: "#1d2327" }, {}],
        { duration: Math.max(260 / rate(), pace * 1.6), easing: "ease-out" }));
    }
    if (showing) sowTimer = setTimeout(tick, k + 2 < steps.length || !isTaking(steps) ? pace : pace + 250 / rate(), k + 1);
  };
  tick(0);
}

/** Does a move end by taking stones (more than one place changes at once)? That step waits a moment longer. */
const isTaking = (steps) => steps[steps.length - 1].at.length > 1;

/* ---------- thinking ---------- */

function think(minnie) {
  scores = null;
  startSowing(minnie);
  render(minnie);
  minnie.getSuggestions().then((moves) => {
    if (!moves) return; // nothing to show, or the board has changed since
    scores = moves;
    render(minnie);
  });
}

/* ---------- moves and tools ---------- */

function sow(minnie, r, c) {
  const { state, player } = minnie.getState();
  if (minnie.isAiTurn() || M.isOver(state)) return; // MinnieMax is playing this turn itself
  if (r !== M.rowOf(player) || state.smolPockets[r][c] === 0) return;
  played = [r, c];
  const next = M.getNextState(state, player, played);
  minnie.pushState(next.state, next.player); // redraws through onChange
}

/** Tap a pit: pick it to set while editing, or sow from it. */
function tapPit(minnie, at) {
  if (minnie.editing) {
    settingAt = at;
    return render(minnie);
  }
  if (at[0] !== "big") sow(minnie, at[0], at[1]);
}

/** − and + while editing: one stone fewer or more in the picked pit or store. */
function step(minnie, by) {
  if (!minnie.editing) return;
  const { state } = minnie.editing, at = settingAt;
  const n = Math.max(0, Math.min(stonesIn(state, at) + by, M.most(state, at)));
  if (at[0] === "big") state.bigPockets[at[1]] = n;
  else state.smolPockets[at[0]][at[1]] = n;
  render(minnie);
}

function startEditing(minnie) {
  settingAt = [M.rowOf(minnie.getState().player), 0];
  minnie.startEditing();
}

/** Keep the edited board as a new step, so Undo brings back the old one. */
function stopEditing(minnie) {
  minnie.stopEditing(M.stateFor(minnie.editing.state));
}

turnAround(Playset.store.read(FLIP_KEY, false) === true);

new MinnieMax({
  el: document.querySelector(".minniemax"),
  localStorageKey: STORAGE_KEY,
  isValidState: ({ state }) => M.isValid(state), // a save from an older or broken copy: keep the steps that make sense
  getStateKey: ({ state, player }) => state.bigPockets.join() + "|" + state.smolPockets.join("|") + "|" + player,
  initialState: M.initialState(),
  getMoves: ({ state, player }) => M.getMoves(state, player),
  getNextState: ({ minnie, state, player, move }) => {
    const next = M.getNextState(state, player, move);
    if (minnie && state === minnie.getState().state) madeBy.set(next.state, move); // a move from here, not one further ahead
    return next;
  },
  getStateScore: ({ state, player }) => M.getStateScore(state, player),
  isGameOver: ({ state }) => M.isOver(state),
  onChange: ({ minnie }) => think(minnie),
  onReady: ({ minnie }) => {
    pits.forEach((row, r) => row.forEach((pit, c) => pit.addEventListener("click", () => tapPit(minnie, [r, c]))));
    stores.forEach((store, c) => store.addEventListener("click", () => tapPit(minnie, ["big", c])));
    fewerEl.addEventListener("click", () => step(minnie, -1));
    moreEl.addEventListener("click", () => step(minnie, 1));
    flipEl.addEventListener("click", () => {
      turnAround(!flipped);
      Playset.store.write(FLIP_KEY, flipped);
      render(minnie);
    });
    undoEl.addEventListener("click", () => minnie.undo());
    turnEl.addEventListener("click", () => minnie.switchTurn());
    editEl.addEventListener("click", stopMoving);
    editEl.addEventListener("click", () => (minnie.editing ? stopEditing(minnie) : startEditing(minnie)));
    clearEl.addEventListener("click", () => {
      if (!minnie.editing) return;
      minnie.editing.state = { bigPockets: [0, 0], smolPockets: [Array(M.PITS).fill(0), Array(M.PITS).fill(0)] };
      render(minnie);
    });
    window.MancalaApp = {
      minnie,
      get scores() { return scores; },
      get editing() { return !!minnie.editing; },
    };
  },
});
