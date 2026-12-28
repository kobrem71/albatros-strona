// USTAWIENIA TAKTYCZNE (11 zawodników). Żeby dodać nowe, dopisz linijkę.
// Zapis: "pozycja@x,y", gdzie x to procent szerokości boiska od lewej, a y
// procent wysokości od góry (atakujemy w górę). Bramkarz dochodzi sam, więc
// w każdej linijce musi być dokładnie 10 pozycji.
const RAW = {
  "4-4-2": "LO@13,69 ŚO@37,73 ŚO@63,73 PO@87,69 LP@13,45 ŚP@37,49 ŚP@63,49 PP@87,45 N@36,20 N@64,20",
  "4-4-2 romb": "LO@13,69 ŚO@37,73 ŚO@63,73 PO@87,69 DP@50,57 LP@22,44 PP@78,44 OP@50,33 N@34,16 N@66,16",
  "4-3-3": "LO@13,69 ŚO@37,73 ŚO@63,73 PO@87,69 DP@50,55 ŚP@28,44 ŚP@72,44 LS@15,22 N@50,16 PS@85,22",
  "4-2-3-1": "LO@13,69 ŚO@37,73 ŚO@63,73 PO@87,69 DP@36,54 DP@64,54 LP@15,33 OP@50,35 PP@85,33 N@50,14",
  "4-1-4-1": "LO@13,69 ŚO@37,73 ŚO@63,73 PO@87,69 DP@50,56 LP@13,37 ŚP@37,40 ŚP@63,40 PP@87,37 N@50,16",
  "4-5-1": "LO@13,69 ŚO@37,73 ŚO@63,73 PO@87,69 LP@11,41 ŚP@31,46 ŚP@50,50 ŚP@69,46 PP@89,41 N@50,18",
  "4-3-1-2": "LO@13,69 ŚO@37,73 ŚO@63,73 PO@87,69 ŚP@25,49 DP@50,54 ŚP@75,49 OP@50,34 N@34,16 N@66,16",
  "3-5-2": "ŚO@25,72 ŚO@50,74 ŚO@75,72 LW@11,48 ŚP@32,45 DP@50,54 ŚP@68,45 PW@89,48 N@36,20 N@64,20",
  "3-4-3": "ŚO@25,72 ŚO@50,74 ŚO@75,72 LW@12,47 ŚP@37,50 ŚP@63,50 PW@88,47 LS@20,22 N@50,16 PS@80,22",
  "3-4-2-1": "ŚO@25,72 ŚO@50,74 ŚO@75,72 LW@12,50 ŚP@37,53 ŚP@63,53 PW@88,50 OP@33,32 OP@67,32 N@50,14",
  "5-3-2": "LW@10,64 ŚO@29,72 ŚO@50,74 ŚO@71,72 PW@90,64 ŚP@26,46 ŚP@50,50 ŚP@74,46 N@36,20 N@64,20",
  "5-4-1": "LW@10,65 ŚO@29,72 ŚO@50,74 ŚO@71,72 PW@90,65 LP@15,42 ŚP@38,46 ŚP@62,46 PP@85,42 N@50,18",
};

// Stałe identyfikatory miejsc w bazie (tactic/current → slots). Nazwy pochodzą
// z pierwszej wersji planszy, która znała tylko 3-5-2. NIE zmieniaj ich ani
// kolejności: dzięki nim skład zapisany przed dodaniem ustawień wczytuje się
// na swoje miejsca. W innych ustawieniach to tylko klucze, bez znaczenia.
export const SLOT_IDS = ["gk", "cb1", "cb2", "cb3", "lwb", "cm1", "cdm", "cm2", "rwb", "st1", "st2"];
export const DEFAULT_FORMATION = "3-5-2"; // dokument bez pola "formation" = stara plansza

export const POSITION_NAMES = {
  BR: "Bramkarz", LO: "Lewy obrońca", ŚO: "Środkowy obrońca", PO: "Prawy obrońca",
  LW: "Lewy wahadłowy", PW: "Prawy wahadłowy", DP: "Defensywny pomocnik",
  LP: "Lewy pomocnik", ŚP: "Środkowy pomocnik", PP: "Prawy pomocnik",
  OP: "Ofensywny pomocnik", LS: "Lewy skrzydłowy", PS: "Prawy skrzydłowy", N: "Napastnik",
};

// { "4-4-2": { gk: {label, x, y}, cb1: {...}, ... }, ... }
export const FORMATIONS = Object.fromEntries(
  Object.entries(RAW).map(([name, text]) => {
    const spots = [{ label: "BR", x: 50, y: 90 }];
    for (const part of text.split(" ")) {
      const [label, xy] = part.split("@");
      const [x, y] = xy.split(",").map(Number);
      spots.push({ label, x, y });
    }
    return [name, Object.fromEntries(SLOT_IDS.map((id, i) => [id, spots[i]]))];
  })
);

export const LIMITS = { x: [6, 94], y: [5, 93] };
export const clamp = (v, [min, max]) => Math.min(max, Math.max(min, v));

// Pozycje kółek: domyślne dla ustawienia, nadpisane tym, co przesunął trener.
// Wszystko z bazy jest sprawdzane, bo zapisać może do niej każdy.
export function layoutFor(formation, saved) {
  const out = {};
  for (const [id, base] of Object.entries(FORMATIONS[formation])) {
    const s = (saved && saved[id]) || {};
    out[id] = {
      label: Object.hasOwn(POSITION_NAMES, s.label) ? s.label : base.label,
      x: Number.isFinite(s.x) ? clamp(s.x, LIMITS.x) : base.x,
      y: Number.isFinite(s.y) ? clamp(s.y, LIMITS.y) : base.y,
    };
  }
  return out;
}

// Zmiana ustawienia nie gubi składu: bramkarz zostaje w bramce, a reszta
// rozstawia się tak, żeby wszyscy razem przesunęli się jak najmniej (kwadrat
// odległości pilnuje, żeby nikt nie wędrował z obrony do ataku). Sprawdzamy
// wszystkie zestawy zajętych miejsc: 2^10, więc liczy się od razu.
export function moveSquad(slots, layout, formation) {
  const target = FORMATIONS[formation];
  const field = SLOT_IDS.filter((id) => id !== "gk");
  const from = field.filter((id) => slots[id]);
  let best = new Map([[0, { cost: 0, picks: [] }]]); // zajęte miejsca (bity) -> najtańszy układ
  for (const id of from) {
    const next = new Map();
    for (const [taken, { cost, picks }] of best) {
      field.forEach((to, i) => {
        if (taken & (1 << i)) return;
        const c = cost + (layout[id].x - target[to].x) ** 2 + (layout[id].y - target[to].y) ** 2;
        const key = taken | (1 << i);
        if (!next.has(key) || c < next.get(key).cost) next.set(key, { cost: c, picks: [...picks, to] });
      });
    }
    best = next;
  }
  const { picks } = [...best.values()].reduce((a, b) => (b.cost < a.cost ? b : a));
  const out = Object.fromEntries(SLOT_IDS.map((id) => [id, ""]));
  out.gk = slots.gk || "";
  from.forEach((id, i) => (out[picks[i]] = slots[id]));
  return out;
}
