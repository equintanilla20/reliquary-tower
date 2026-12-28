import { OmnibarSearch } from "@/components/OmnibarSearch";
import { PublicDeckBrowser } from "@/components/PublicDeckBrowser";

export default function HomePage() {
  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Welcome to the tower
          </h1>
          <p className="text-sm text-ink-muted">
            Search decks, players, or cards — or browse the latest community
            builds below.
          </p>
        </div>

        <OmnibarSearch />
      </section>

      <PublicDeckBrowser />
    </div>
  );
}
