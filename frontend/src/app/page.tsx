"use client";

import { useAuth } from "@/context/AuthContext";

export default function HomePage() {
  const { user, isAuthenticated, openAuthModal } = useAuth();

  return (
    <div className="space-y-8">
      <section className="cyber-panel rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-xs tracking-[0.2em] text-cyber-cyan uppercase">
              Public Deck Archive
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Reliquary Tower
            </h1>
            <p className="mt-2 max-w-xl text-sm text-ink-muted">
              Browse community decks, inspect card printings, and track your
              Magic: The Gathering collection.
            </p>
          </div>

          {!isAuthenticated ? (
            <button
              type="button"
              onClick={() => openAuthModal("register")}
              className="cyber-glow-orange shrink-0 cursor-pointer self-start rounded-lg bg-cyber-orange px-4 py-2 text-sm font-semibold text-void transition-all hover:brightness-110 sm:self-auto"
            >
              Get started
            </button>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-cyber-cyan/40 bg-cyber-cyan/10 px-3.5 py-2 font-mono text-xs text-cyber-cyan">
              <span className="h-2 w-2 rounded-full bg-cyber-cyan" />
              <span>Signed in as {user?.username}</span>
            </div>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-dashed border-cyber-indigo/80 bg-surface/40 px-6 py-12 text-center">
        <p className="font-mono text-xs tracking-[0.18em] text-cyber-blue uppercase">
          Next up — Issue #72
        </p>
        <p className="mt-2 text-sm text-ink-muted">
          Unified omnibar search (Decks, Users, Cards) and the live public deck
          browser will mount right here.
        </p>
      </section>
    </div>
  );
}
