import React, { useEffect, useMemo, useState } from "react";

// === CONFIG ===
const DRAFTERS = ["Sarah", "Lora", "Eddie", "Abby", "Chene", "Ian", "David", "Joan"]; // draft order
const DEFAULT_ROUNDS = 4; // locked to 4 rounds by request

// Auto-loaded from your earlier CSV (Player names only)
const EMBEDDED_PLAYERS = [
  "Lamar Jackson","Jonathan Taylor","Ja'Marr Chase","Puka Nacua","Drake Maye","Caleb Williams","Trey McBride","Justin Jefferson","Tua Tagovailoa","Davante Adams","Derrick Henry","Nico Collins","Bo Nix","Tyrone Tracy Jr.","Kyren Williams","DK Metcalf","Jaylen Waddle","Jordan Addison","Courtland Sutton","Brian Thomas Jr.","Travis Etienne Jr.","Jauan Jennings","Bryce Young","TreVeyon Henderson","J.K. Dobbins","Kyle Pitts Sr.","Aaron Jones Sr.","Jameson Williams","Mark Andrews","Ka'imi Fairbairn","Darnell Mooney","Tyjae Spears","Hunter Henry","Chuba Hubbard","Hollywood Brown","Brian Robinson Jr.","Jayden Higgins","Bhayshul Tuten","Baker Mayfield","Omariion Hampton","Joe Mixon","Jason Sanders","Chris Godwin Jr.","Justin Fields","Isaac Guerendo","Breece Hall","Cade Otton","Nick Folk","Travis Hunter","Rachaad White","Emeka Egbuka","Jayden Reed","Chase McLaughlin"
];

export default function App() {
  const [rounds, setRounds] = useState(DEFAULT_ROUNDS);
  const [snake, setSnake] = useState(true);
  const [player, setPlayer] = useState("");
  const [notes, setNotes] = useState("");
  const [picks, setPicks] = useState([]); // {overall, round, slot, drafter, player, notes}

  // === Simple Auth (drafter name claim) ===
  const [currentUser, setCurrentUser] = useState("");

  // === Player pool ===
  const [poolInput, setPoolInput] = useState("");
  const [pool, setPool] = useState([]); // string[] available players
  const [filter, setFilter] = useState("");

  const totalSlots = useMemo(() => rounds * DRAFTERS.length, [rounds]);

  // Preload available players from embedded CSV names
  useEffect(() => { setPool(EMBEDDED_PLAYERS); }, []);

  // Is current user allowed to draft right now?
  const isAuthorized = useMemo(() => {
    if (!currentUser) return false;
    const idx = picks.length; // 0-based overall
    const roundIdx = Math.floor(idx / DRAFTERS.length);
    const pickInRound = idx % DRAFTERS.length;
    const isReversed = snake && roundIdx % 2 === 1;
    const slot = isReversed ? DRAFTERS.length - 1 - pickInRound : pickInRound;
    const onClock = DRAFTERS[slot];
    return onClock && onClock.toLowerCase() === currentUser.toLowerCase();
  }, [currentUser, picks.length, snake]);

  // Compute current drafter index accounting for snake
  const current = useMemo(() => {
    const idx = picks.length; // 0-based overall
    if (idx >= totalSlots) return { drafter: "Done", round: rounds, slot: 0 };
    const roundIdx = Math.floor(idx / DRAFTERS.length); // 0-based round
    const pickInRound = idx % DRAFTERS.length; // 0..n-1
    const isReversed = snake && roundIdx % 2 === 1;
    const slot = isReversed ? DRAFTERS.length - 1 - pickInRound : pickInRound;
    return {
      drafter: DRAFTERS[slot],
      round: roundIdx + 1,
      slot: slot,
      isReversed,
    };
  }, [picks.length, rounds, snake]);

  function addPick(name) {
    const chosen = (name ?? player).trim();
    if (!chosen) return;
    if (currentUser && !isAuthorized) {
      alert("It's not your turn yet.");
      return;
    }
    const overall = picks.length + 1;
    const roundIdx = Math.floor(picks.length / DRAFTERS.length) + 1;
    const pickInRound = (picks.length % DRAFTERS.length) + 1;
    const isReversed = snake && (roundIdx - 1) % 2 === 1;
    const slot = isReversed ? DRAFTERS.length - pickInRound : pickInRound - 1;

    const entry = { overall, round: roundIdx, pickInRound, slot, drafter: DRAFTERS[slot], player: chosen, notes: notes.trim(), time: new Date().toLocaleTimeString() };
    setPicks((p) => [...p, entry]);
    setPool((list) => list.filter((x) => x.toLowerCase() !== chosen.toLowerCase()));
    setPlayer("");
    setNotes("");
  }

  function undo() {
    setPicks((p) => {
      const copy = [...p];
      const last = copy.pop();
      if (last) setPool((list) => [last.player, ...list]);
      return copy;
    });
  }

  function reset() {
    if (confirm("Clear all picks?")) setPicks([]);
  }

  function exportCSV() {
    const header = ["Overall","Round","PickInRound","Drafter","Player","Notes","Time"];
    const rows = picks.map((r) => [r.overall,r.round,r.pickInRound,r.drafter,r.player,r.notes,r.time]);
    const csv = [header, ...rows]
      .map((row) => row.map(String).map((s) => '"' + s.replaceAll('"','""') + '"').join(","))
      .join("\\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `draft_picks_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // Parse CSV text -> name list (uses first column "Player" if present, otherwise every cell)
  function parseCSVToNames(text) {
    const lines = text.split(/\\r?\\n/).filter(Boolean);
    if (lines.length === 0) return [];
    const cells = lines.map((ln) => ln.split(",").map((c) => c.replace(/^\\\"|\\\"$/g, "").trim()));
    const header = cells[0].map((c) => c.toLowerCase());
    const playerColIdx = header.indexOf("player");
    if (playerColIdx !== -1) {
      return cells.slice(1).map((row) => row[playerColIdx]).filter(Boolean);
    }
    // Otherwise, take first column of each row
    return cells.map((row) => row[0]).filter(Boolean);
  }

  // File input handler: import CSV list and load to pool
  function importCSVFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      const names = parseCSVToNames(text);
      setPool(names);
    };
    reader.readAsText(file);
  }

  function seedPool() {
    const names = poolInput
      .split(/\\n|,/) // new lines or commas
      .map((s) => s.trim())
      .filter(Boolean);
    setPool(names);
  }

  // Build a grid for the draft board
  const board = useMemo(() => {
    const grid = Array.from({ length: rounds }, () => Array(DRAFTERS.length).fill(null));
    picks.forEach((p) => {
      const r = p.round - 1;
      if (grid[r]) grid[r][p.slot] = p;
    });
    return grid;
  }, [picks, rounds]);

  const filteredPool = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return pool;
    return pool.filter((n) => n.toLowerCase().includes(q));
  }, [pool, filter]);

  return (
    <div className="min-h-screen p-6 bg-gray-50 text-gray-900">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Fantasy Draft Tracker</h1>
          <div className="flex items-center gap-4">
            <div className="text-sm opacity-70">Order: {DRAFTERS.join(" → ")}{snake ? " (snake)" : ""}</div>
            <div className="flex items-center gap-2 bg-white rounded-xl shadow px-3 py-2">
              <input
                className="border rounded-lg p-1 text-sm"
                placeholder="Type your name (e.g., Abby)"
                value={currentUser}
                onChange={(e) => setCurrentUser(e.target.value)}
              />
              <span className={`text-xs px-2 py-1 rounded-lg ${isAuthorized ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'}`}>
                {currentUser ? (isAuthorized ? 'Your turn' : 'Waiting…') : 'Not signed in'}
              </span>
            </div>
          </div>
        </header>

        {/* Controls */}
        <div className="grid lg:grid-cols-3 gap-4 items-start">
          {/* Left: settings */}
          <div className="bg-white rounded-2xl shadow p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-medium">Rounds</div>
                <input type="number" min={1} className="mt-1 w-24 border rounded-xl p-2" value={rounds} onChange={(e) => setRounds(Math.max(1, Number(e.target.value) || 1))} />
              </div>
              <label className="mt-3 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={snake} onChange={(e) => setSnake(e.target.checked)} />
                Snake draft
              </label>
            </div>
            <div className="mt-4 text-sm mb-2">
              <span className="opacity-70">On the clock:</span>
              <span className="ml-2 font-semibold">{current.drafter}</span>
              <span className="ml-2">(Round {current.round})</span>
            </div>
            <div className="grid grid-cols-1 gap-2">
              <input className="border rounded-xl p-2" placeholder="Player name" value={player} onChange={(e) => setPlayer(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addPick()} />
              <input className="border rounded-xl p-2" placeholder="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addPick()} />
              <div className="flex gap-2">
                <button onClick={() => addPick()} disabled={currentUser && !isAuthorized} className={`flex-1 rounded-xl px-3 py-2 text-white ${currentUser && !isAuthorized ? 'bg-gray-400 cursor-not-allowed' : 'bg-black'}`}>Draft</button>
                <button onClick={undo} className="rounded-xl px-3 py-2 border">Undo</button>
                <button onClick={reset} className="rounded-xl px-3 py-2 border">Reset</button>
              </div>
            </div>
          </div>

          {/* Middle: draft board */}
          <div className="bg-white rounded-2xl shadow p-4 overflow-auto lg:col-span-2">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="text-left p-2">Round</th>
                  {DRAFTERS.map((d) => (
                    <th key={d} className="text-left p-2 whitespace-nowrap">{d}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {board.map((row, rIdx) => (
                  <tr key={rIdx} className="odd:bg-gray-50">
                    <td className="p-2 font-medium">{rIdx + 1}</td>
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="p-2 align-top">
                        {cell ? (
                          <div>
                            <div className="font-semibold">{cell.player}</div>
                            <div className="opacity-70">#{cell.overall} • {cell.drafter}</div>
                            {cell.notes && <div className="opacity-60 italic">{cell.notes}</div>}
                          </div>
                        ) : (
                          <div className="opacity-40">—</div>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Right sidebar: Player Pool & Picks */}
          <div className="bg-white rounded-2xl shadow p-4 lg:col-span-3 xl:col-span-3">
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
              {/* Available Players */}
              <div className="md:col-span-1 xl:col-span-2">
                <div className="font-semibold mb-2">Available Players</div>
                <div className="flex gap-2 mb-2">
                  <input className="border rounded-xl p-2 flex-1" placeholder="Paste names, one per line or comma-separated" value={poolInput} onChange={(e) => setPoolInput(e.target.value)} />
                  <button onClick={seedPool} className="rounded-xl px-3 py-2 border">Load</button>
                  <label className="rounded-xl px-3 py-2 border cursor-pointer">
                    Import CSV
                    <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files && e.target.files[0] && importCSVFile(e.target.files[0])} />
                  </label>
                </div>
                <input className="border rounded-xl p-2 w-full mb-2" placeholder="Filter" value={filter} onChange={(e) => setFilter(e.target.value)} />
                <div className="max-h-64 overflow-auto border rounded-xl p-2">
                  {filteredPool.length === 0 ? (
                    <div className="opacity-50 text-sm">No players loaded or all filtered.</div>
                  ) : (
                    <ul className="space-y-1">
                      {filteredPool.map((n, i) => (
                        <li key={i} className="flex items-center justify-between gap-2">
                          <span className="truncate">{n}</span>
                          <button onClick={() => addPick(n)} disabled={currentUser && !isAuthorized} className={`text-xs px-2 py-1 rounded-lg ${currentUser && !isAuthorized ? 'bg-gray-300 text-gray-600 cursor-not-allowed' : 'bg-black text-white'}`}>Draft →</button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Pick Log */}
              <div className="md:col-span-1">
                <div className="font-semibold mb-2">Picked Players</div>
                <ol className="list-decimal ml-6 space-y-1 max-h-64 overflow-auto pr-2">
                  {picks.map((p) => (
                    <li key={p.overall}>
                      #{p.overall} • {p.drafter} → <span className="font-semibold">{p.player}</span>
                    </li>
                  ))}
                </ol>
                <div className="mt-3 flex gap-2">
                  <button onClick={exportCSV} className="rounded-xl px-3 py-2 bg-black text-white text-sm">Export CSV</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* (Legacy) Full Pick Log */}
        <div className="bg-white rounded-2xl shadow p-4">
          <div className="font-semibold mb-2">Full Pick Log</div>
          <ol className="list-decimal ml-6 space-y-1">
            {picks.map((p) => (
              <li key={p.overall}>
                #{p.overall} • R{p.round} P{p.pickInRound} • {p.drafter} → <span className="font-semibold">{p.player}</span>{p.notes ? ` — ${p.notes}` : ""}
              </li>
            ))}
          </ol>
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap gap-2">
          <button onClick={exportCSV} className="rounded-xl px-4 py-2 bg-black text-white">Export CSV</button>
          <button onClick={reset} className="rounded-xl px-4 py-2 border">Reset Board</button>
        </div>
      </div>
    </div>
  );
}
