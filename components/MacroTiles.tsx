import { getMacroIndicators, type MacroIndicator, type Result } from "@/lib/market";
import { fmtPct } from "@/lib/format";

function Tile({ title, r }: { title: string; r: Result<MacroIndicator> }) {
  return (
    <div className="stat">
      <div className="stat-label">{title}</div>
      <div className="stat-value">{r.ok ? fmtPct(r.data.value) : "Indisponível"}</div>
      <div className="stat-foot">{r.ok ? `Ref. ${r.data.referenceDate} · ${r.source}` : r.error}</div>
    </div>
  );
}

export async function MacroTiles() {
  const m = await getMacroIndicators();
  return (
    <div className="grid grid-3">
      <Tile title="Selic meta (a.a.)" r={m.selic} />
      <Tile title="CDI (a.a.)" r={m.cdi} />
      <Tile title="IPCA 12 meses" r={m.ipca12m} />
    </div>
  );
}
