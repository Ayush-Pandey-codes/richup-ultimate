import Link from "next/link";
import { Dice5, Gavel, Globe2, Handshake, Home, KeyRound, Landmark, MoveRight, Scale, Trophy } from "lucide-react";
import { BOARD, GROUP_COLORS } from "@/lib/game/board";

export const metadata = { title: "How to play — Richup Ultimate" };

const SECTIONS = [
  {
    icon: Dice5,
    title: "Your turn",
    body: [
      "Roll two dice and move clockwise. Doubles grant another roll — three doubles in one turn send you to Detention.",
      "Landing on an unowned deed lets you buy it at the printed price. Decline and the deed goes to auction when the table has auctions enabled.",
      "End your turn when the board settles. Timers auto-advance abandoned turns so a table never stalls.",
    ],
  },
  {
    icon: Landmark,
    title: "Rent and colour groups",
    body: [
      "Owning every deed in a colour group doubles the base rent of undeveloped properties in that group.",
      "Railroads pay $25, $50, $100 or $200 depending on how many the owner holds. Utilities pay 4× the dice total, or 10× with both utilities.",
      "Mortgaged properties collect no rent until the owner lifts the mortgage for 55% of the purchase price.",
    ],
  },
  {
    icon: Home,
    title: "Build and sell",
    body: [
      "You need the full colour group, no mortgages in it, and the bank must have houses left before you can build.",
      "Build evenly — the number of buildings in a group can only differ by one. Four houses upgrade into a hotel.",
      "Selling a building returns half of its construction cost. Buildings must be sold evenly too.",
    ],
  },
  {
    icon: Handshake,
    title: "Trades",
    body: [
      "On your turn you can offer cash, deeds, or both to a single rival, and request cash and deeds in return.",
      "Properties with buildings or mortgages cannot be traded. Offers are re-validated at the moment of acceptance, so assets cannot be duplicated.",
      "Trades expire after 60 seconds if nobody answers.",
    ],
  },
  {
    icon: Gavel,
    title: "Auctions",
    body: [
      "When you decline a purchase, every active player may bid. Bids must beat the current bid by at least $10 and cannot exceed your cash.",
      "The highest bidder holds the bid and cannot pass while leading. The auction ends when every rival has passed or the timer expires.",
      "Cities accepted at face value are often cheaper than a bidding war. Budget accordingly.",
    ],
  },
  {
    icon: Globe2,
    title: "The Living World",
    body: [
      "Every completed loop (any player passing the Start Gate) advances a shared global clock. Every five global laps the world enters a new era with a global event — three laps in World Chaos.",
      "A forecast appears two laps early: the event's category, the districts likely to be affected and the expected direction. The name and exact numbers stay hidden until activation.",
      "Events change rents, valuations, salaries, taxes and construction costs through multiplicative modifiers that are clamped for fairness. Districts and rails/utilities can be targeted individually.",
      "Temporary events last five laps, extended events ten, and a few legendary events are permanent. Up to any number of events can stack; the match HUD always shows what is active and why.",
      "Expanded and World Chaos modes add investments: stake cash in district projects that mature after several laps, with returns influenced by which events were active.",
    ],
  },
  {
    icon: KeyRound,
    title: "Detention, cards and victory",
    body: [
      "Detention allows three attempts at doubles, paying the fine, or using a release card. A failed third attempt releases you and charges the fine.",
      "Chance and Community decks hold original events: dividends, repairs, forced moves, per-player payments and release cards.",
      "You win when every rival is bankrupt. If your debt exceeds your liquid assets, buildings are sold and mortgages raised automatically before bankruptcy.",
    ],
  },
];

export default function HowToPlayPage() {
  return (
    <div className="flex flex-col gap-10 pb-8">
      <header className="panel relative overflow-hidden p-6 sm:p-9">
        <div className="absolute inset-0 -z-10 bg-gradient-to-br from-sky/10 via-transparent to-mint/10" aria-hidden="true" />
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-mint">Rulebook</p>
        <h1 className="mt-2 text-3xl font-black text-white sm:text-4xl">How to play Richup Ultimate</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
          A complete property trading game in under half an hour. Own the board by collecting colour groups,
          developing them, and negotiating better than everyone else at the table.
        </p>
        <div className="mt-5 flex flex-wrap gap-2 text-xs">
          <span className="chip"><Scale className="h-3.5 w-3.5" /> Server-validated rules</span>
          <span className="chip"><MoveRight className="h-3.5 w-3.5" /> 40 spaces</span>
          <span className="chip"><Trophy className="h-3.5 w-3.5" /> Last player standing wins</span>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        {SECTIONS.map((section) => (
          <section key={section.title} className="panel p-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-white">
              <span className="grid h-9 w-9 place-items-center rounded-lg border border-line bg-ink text-mint">
                <section.icon className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              {section.title}
            </h2>
            <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-300">
              {section.body.map((line) => (
                <li key={line} className="flex gap-2.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-mint/70" aria-hidden="true" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <section className="panel p-5">
        <h2 className="text-lg font-bold text-white">Colour group reference</h2>
        <p className="mt-1 text-sm text-muted">Prices, build costs and the base rent of each deed on the board.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(GROUP_COLORS).map(([group, colors]) => {
            const spaces = BOARD.filter((space) => space.group === group);
            return (
              <div key={group} className="rounded-xl border border-line bg-ink/70 p-3">
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full" style={{ background: colors.bg }} aria-hidden="true" />
                  <p className="text-sm font-bold text-white">{colors.label}</p>
                </div>
                <ul className="mt-2 space-y-1 text-xs text-muted">
                  {spaces.map((space) => (
                    <li key={space.id} className="flex items-center justify-between gap-2">
                      <span className="truncate">{space.name}</span>
                      <span className="font-mono text-slate-200">${space.price}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[10px] uppercase tracking-wide text-muted">Build cost ${spaces[0]?.houseCost}</p>
              </div>
            );
          })}
          <div className="rounded-xl border border-line bg-ink/70 p-3">
            <p className="text-sm font-bold text-white">Transit & utilities</p>
            <ul className="mt-2 space-y-1 text-xs text-muted">
              {BOARD.filter((space) => space.type === "railroad" || space.type === "utility").map((space) => (
                <li key={space.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">{space.name}</span>
                  <span className="font-mono text-slate-200">${space.price}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/play" className="btn btn-primary px-6">Enter the lobby</Link>
        <Link href="/leaderboard" className="btn btn-secondary px-6">Check the standings</Link>
      </div>
    </div>
  );
}
