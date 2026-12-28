"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { UserAvatar } from "@/components/UserAvatar";

function TowerLogo() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M12 2L17 6.5V19.5L12 22L7 19.5V6.5L12 2Z"
        stroke="#73fffe"
        strokeWidth="1.5"
      />
      <path d="M12 2V22" stroke="#6287f8" strokeWidth="1.2" strokeOpacity="0.8" />
      <path
        d="M9.5 10.5L12 8.5L14.5 10.5L12 14L9.5 10.5Z"
        fill="#ff6e27"
      />
    </svg>
  );
}

export function TopNav() {
  const pathname = usePathname();
  const { user, isAuthenticated, isLoading, openAuthModal, logout } = useAuth();

  const isHome = pathname === "/";
  const isCollection = pathname.startsWith("/collection");

  return (
    <header className="sticky top-0 z-30 border-b border-cyber-indigo/70 bg-void/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="group flex items-center gap-2.5 text-sm font-semibold tracking-[0.18em] text-ink uppercase transition-colors hover:text-cyber-cyan"
        >
          <TowerLogo />
          <span className="hidden sm:inline">
            Reliquary <span className="text-cyber-cyan">Tower</span>
          </span>
        </Link>

        <nav aria-label="Primary navigation" className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/"
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-all ${
              isHome
                ? "border border-cyber-cyan/60 bg-cyber-cyan/10 text-cyber-cyan"
                : "border border-transparent text-ink-muted hover:border-cyber-indigo hover:bg-surface hover:text-ink"
            }`}
          >
            Home
          </Link>

          {isAuthenticated && (
            <Link
              href="/collection"
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition-all ${
                isCollection
                  ? "border border-cyber-cyan/60 bg-cyber-cyan/10 text-cyber-cyan"
                  : "border border-transparent text-ink-muted hover:border-cyber-indigo hover:bg-surface hover:text-ink"
              }`}
            >
              Collection
            </Link>
          )}

          <div className="mx-1 h-4 w-px bg-cyber-indigo/70" aria-hidden="true" />

          {isLoading ? (
            <div
              className="h-8 w-24 animate-pulse rounded-md bg-surface"
              aria-label="Checking session"
            />
          ) : isAuthenticated && user ? (
            <div className="flex items-center gap-2">
              <Link
                href={`/users/${encodeURIComponent(user.username)}`}
                className="flex items-center gap-2 rounded-md border border-cyber-indigo/80 bg-surface px-2.5 py-1.5 font-mono text-xs text-ink transition-colors hover:border-cyber-blue hover:text-cyber-cyan"
                title={`View ${user.username}'s profile`}
              >
                <UserAvatar
                  username={user.username}
                  avatarCard={user.avatarCard}
                  size="xs"
                  rounded="full"
                  decorative
                />
                <span>{user.username}</span>
              </Link>
              <button
                type="button"
                onClick={logout}
                className="cursor-pointer rounded-md border border-cyber-indigo/80 px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:border-cyber-orange/70 hover:text-cyber-orange"
              >
                Log out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                className="cursor-pointer rounded-md border border-cyber-indigo bg-surface px-3.5 py-1.5 text-sm font-medium text-ink transition-all hover:border-cyber-cyan/70 hover:text-cyber-cyan"
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => openAuthModal("register")}
                className="cyber-glow-orange cursor-pointer rounded-md bg-cyber-orange px-3.5 py-1.5 text-sm font-semibold text-void transition-all hover:brightness-110"
              >
                Sign up
              </button>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}
