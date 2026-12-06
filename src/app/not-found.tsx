import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <div className="panel p-8">
        <p className="text-xs font-bold uppercase tracking-[0.24em] text-mint">Off the board</p>
        <h1 className="mt-2 text-3xl font-black text-white">Space not found</h1>
        <p className="mt-2 text-sm text-muted">That page does not exist. Roll again from the lobby.</p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Link href="/play" className="btn btn-primary flex-1">Go to lobby</Link>
          <Link href="/" className="btn btn-secondary flex-1">Home</Link>
        </div>
      </div>
    </div>
  );
}
