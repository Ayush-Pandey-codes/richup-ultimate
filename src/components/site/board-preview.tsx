import { BOARD, GROUP_COLORS, tileGridPosition } from "@/lib/game/board";

const ACCENT = ["#34d399", "#38bdf8", "#a78bfa", "#fbbf24"];

export default function BoardPreview() {
  return (
    <div className="relative">
      <div className="absolute -inset-6 -z-10 rounded-[36px] bg-gradient-to-br from-mint/15 via-sky/10 to-violet/20 blur-2xl" aria-hidden="true" />
      <div className="board-shell relative aspect-square w-full overflow-hidden p-2 sm:p-3">
        <div className="grid h-full w-full grid-cols-11 grid-rows-11 gap-[2px]">
          {BOARD.map((space) => {
            const { row, col } = tileGridPosition(space.id);
            const group = space.group ? GROUP_COLORS[space.group] : null;
            return (
              <div
                key={space.id}
                style={{ gridRow: row, gridColumn: col, background: group ? `${group.bg}30` : undefined }}
                className="rounded-[3px] border border-white/5 bg-white/[0.03]"
              >
                {group && <div className="h-1.5 w-full rounded-t-[3px]" style={{ background: group.bg }} />}
              </div>
            );
          })}
          <div className="col-start-2 col-end-11 row-start-2 row-end-11 flex flex-col items-center justify-center gap-3 rounded-xl border border-white/5 bg-[#081120]/70 px-4 text-center">
            <div className="flex -space-x-2">
              {[0, 1, 2, 3].map((index) => (
                <span
                  key={index}
                  className="grid h-8 w-8 place-items-center rounded-full border-2 border-[#081120] text-sm shadow-lg sm:h-10 sm:w-10 sm:text-lg"
                  style={{ background: `${ACCENT[index]}22`, borderColor: ACCENT[index] }}
                >
                  {["🦊", "🐼", "🦉", "🦄"][index]}
                </span>
              ))}
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.34em] text-mint sm:text-xs">Richup</p>
              <p className="text-lg font-black tracking-tight text-white sm:text-2xl">Ultimate</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="grid h-9 w-9 rotate-[-8deg] place-items-center rounded-lg border border-white/15 bg-white text-lg font-black text-[#0a1220] shadow-xl sm:h-11 sm:w-11 sm:text-xl">5</span>
              <span className="grid h-9 w-9 rotate-[6deg] place-items-center rounded-lg border border-white/15 bg-white text-lg font-black text-[#0a1220] shadow-xl sm:h-11 sm:w-11 sm:text-xl">3</span>
            </div>
            <span className="chip border-mint/30 bg-mint/10 text-mint">Live multiplayer</span>
          </div>
        </div>
      </div>
      <div className="absolute -left-3 bottom-8 hidden rounded-xl border border-line bg-panel/95 px-3 py-2 shadow-2xl sm:block">
        <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-muted">Union Rail</p>
        <p className="text-sm font-bold text-white">Rent $100</p>
        <p className="text-[10px] text-mint">Owned by Panda</p>
      </div>
      <div className="absolute -right-3 top-10 hidden rounded-xl border border-line bg-panel/95 px-3 py-2 shadow-2xl sm:block">
        <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-muted">Auction live</p>
        <p className="text-sm font-bold text-gold">$260 current bid</p>
        <p className="text-[10px] text-muted">4 bidders watching</p>
      </div>
    </div>
  );
}
