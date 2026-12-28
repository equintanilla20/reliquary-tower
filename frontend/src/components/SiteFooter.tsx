export function SiteFooter() {
  return (
    <footer className="border-t border-cyber-indigo/50 bg-void/70">
      <div className="mx-auto max-w-6xl space-y-2 px-4 py-6 text-center sm:px-6">
        <p className="font-mono text-xs text-ink-muted">
          &copy; 2026 Ezekiel Quintanilla
          <span className="mx-2 text-cyber-indigo" aria-hidden="true">
            ·
          </span>
          Card data and images provided by{" "}
          <a
            href="https://scryfall.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-cyber-cyan/90 transition-colors hover:text-cyber-cyan hover:underline"
          >
            Scryfall
          </a>
          . Not affiliated with Scryfall LLC.
        </p>
        <p className="mx-auto max-w-3xl text-[11px] leading-relaxed text-ink-muted/75">
          Reliquary Tower is unofficial Fan Content permitted under the Fan
          Content Policy. Not approved/endorsed by Wizards. Portions of the
          materials used are property of Wizards of the Coast. &copy;Wizards of
          the Coast LLC.
        </p>
      </div>
    </footer>
  );
}
