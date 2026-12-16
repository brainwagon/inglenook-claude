// ---------------------------------------------------------------------------
// Inglenook abstract solver.
// A state is the loco standing in the headshunt with train T attached, plus
// the contents of the three sidings. Every list is ordered from the points
// end outward (T[0] is the wagon next to the loco). Wagons are canonicalised:
// '1'..'5' are the target wagons in target order, '0' is any filler wagon.
// One abstract move = run into siding X (coupling to whatever is there),
// leave the outermost m wagons, and return to the headshunt with the rest.
// Moves are reversible, so one multi-source BFS from the goal set gives the
// exact distance of every state for every puzzle.
// ---------------------------------------------------------------------------
function SolverCore() {
  const CAP = [3, 5, 3, 3]; // T (headshunt), S1, S2, S3
  const GOAL_S1 = '12345';

  function key(st) { return st[0] + '|' + st[1] + '|' + st[2] + '|' + st[3]; }
  function parse(k) { return k.split('|'); }

  // All neighbours of a state: [{x, m, n, next}]
  function moves(st) {
    const out = [];
    const T = st[0];
    for (let x = 1; x <= 3; x++) {
      const C = st[x];
      const comb = T + C;
      const len = comb.length;
      if (len === 0) continue;
      const mMin = Math.max(0, len - CAP[0]);
      const mMax = Math.min(CAP[x], len);
      for (let m = mMin; m <= mMax; m++) {
        const n = len - m;
        const nT = comb.slice(0, n), nC = comb.slice(n);
        if (nT === T && nC === C) continue;
        const nx = st.slice(); nx[0] = nT; nx[x] = nC;
        out.push({ x, m, n, next: nx });
      }
    }
    return out;
  }

  function isGoal(st) { return st[1] === GOAL_S1; }

  function bfs(sources) {
    const dist = new Map();
    let frontier = [];
    for (const s of sources) { const k = key(s); dist.set(k, 0); frontier.push(s); }
    let d = 0;
    while (frontier.length) {
      const nextF = [];
      d++;
      for (const s of frontier) {
        for (const mv of moves(s)) {
          const k = key(mv.next);
          if (!dist.has(k)) { dist.set(k, d); nextF.push(mv.next); }
        }
      }
      frontier = nextF;
    }
    return dist;
  }

  // goal states: S1 = 12345, three fillers spread over T, S2, S3
  const goals = [], goals0 = [];
  for (let t = 0; t <= 3; t++) for (let a = 0; a <= 3; a++) {
    const b = 3 - t - a;
    if (b < 0 || b > 3) continue;
    const st = ['0'.repeat(t), GOAL_S1, '0'.repeat(a), '0'.repeat(b)];
    goals.push(st);
    if (t === 0) goals0.push(st);
  }
  const t0 = Date.now();
  const dG = bfs(goals);
  const dG0 = bfs(goals0);
  const buildMs = Date.now() - t0;

  // Par measured in loco movements (each change of direction is a move).
  // A run in and back out is 2; the final run may end with the loco left in
  // siding 1 (when nothing comes back out), which saves the return trip.
  function value(st) {
    const k = key(st);
    if (isGoal(st)) return 0;
    const a = dG.get(k), b = dG0.get(k);
    if (a === undefined) return Infinity;
    return Math.min(2 * a, b === undefined ? Infinity : 2 * b - 1);
  }

  function bestMove(st) {
    if (isGoal(st)) return null;
    const v = value(st);
    let best = null, bestCost = Infinity;
    for (const mv of moves(st)) {
      let c;
      if (isGoal(mv.next)) c = mv.n === 0 ? 1 : 2;
      else c = 2 + value(mv.next);
      if (c < bestCost) { bestCost = c; best = mv; }
    }
    if (best) best.cost = bestCost;
    return best;
  }

  function solution(st) {
    const seq = [];
    let cur = st.slice(), guard = 0;
    while (!isGoal(cur) && guard++ < 60) {
      const mv = bestMove(cur);
      if (!mv) break;
      seq.push({ x: mv.x, m: mv.m, n: mv.n });
      cur = mv.next;
    }
    return seq;
  }

  return { moves, value, bestMove, solution, isGoal, size: dG.size, buildMs, CAP };
}
