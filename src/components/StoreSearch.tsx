"use client";

import { useMemo, useRef, useState } from "react";
import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, Clock, Flame, Search, ShoppingBag, X } from "lucide-react";
import type { SearchResult } from "@/components/cart-events";

const RECENT_KEY = "nexus:recent-searches";
const MAX_RECENT = 4;

const QUICK_LINKS = [
  { href: "/store", label: "Browse all products" },
  { href: "/deals", label: "Special offers" },
  { href: "/categories", label: "Shop by category" },
];

type Option = { href: string; kind: "product" | "recent" | "quick" | "all" };

function readRecent(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is string => typeof value === "string").slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

export function StoreSearch({ variant = "header" }: { variant?: "header" | "mobile" }) {
  const router = useRouter();
  const pathname = usePathname();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);

  const term = query.trim();
  const searchMode = term.length >= 2;
  const listId = `search-panel-${variant}`;

  useEffect(() => {
    setRecent(readRecent());
  }, []);

  useEffect(() => {
    if (variant !== "header") return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [variant]);

  useEffect(() => {
    setOpen(false);
    setQuery("");
    setResults([]);
    setActiveIndex(-1);
  }, [pathname]);

  useEffect(() => {
    if (!open || !searchMode) {
      setResults([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!res.ok) throw new Error("search failed");
        const data = (await res.json()) as { results?: SearchResult[] };
        setResults(Array.isArray(data.results) ? data.results : []);
        setLoading(false);
      } catch {
        if (!controller.signal.aborted) {
          setResults([]);
          setLoading(false);
        }
      }
    }, 180);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [term, searchMode, open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const options = useMemo<Option[]>(() => {
    if (searchMode) {
      return [
        ...results.map((result) => ({ href: `/product/${result.slug}`, kind: "product" as const })),
        { href: `/store?q=${encodeURIComponent(term)}`, kind: "all" as const },
      ];
    }
    return [
      ...recent.map((value) => ({ href: `/store?q=${encodeURIComponent(value)}`, kind: "recent" as const })),
      ...QUICK_LINKS.map((link) => ({ href: link.href, kind: "quick" as const })),
    ];
  }, [searchMode, results, recent, term]);

  const allIndex = results.length;

  function remember(value: string) {
    const clean = value.trim().slice(0, 80);
    if (clean.length < 2) return;
    const next = [clean, ...recent.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, MAX_RECENT);
    setRecent(next);
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
  }

  function close() {
    setOpen(false);
    setActiveIndex(-1);
  }

  function clearRecent() {
    setRecent([]);
    try {
      window.localStorage.removeItem(RECENT_KEY);
    } catch {
      /* storage unavailable */
    }
  }

  function go(index: number) {
    const option = options[index];
    if (!option) return;
    if (searchMode) remember(term);
    close();
    router.push(option.href);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) setOpen(true);
      if (options.length > 0) setActiveIndex((index) => (index + 1) % options.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (options.length > 0) setActiveIndex((index) => (index <= 0 ? options.length - 1 : index - 1));
    } else if (event.key === "Enter") {
      if (open && activeIndex >= 0 && activeIndex < options.length) {
        event.preventDefault();
        go(activeIndex);
      } else {
        remember(query);
        close();
      }
    } else if (event.key === "Escape") {
      if (open) {
        event.preventDefault();
        close();
      }
    } else if (event.key === "Tab") {
      close();
    }
  }

  const panelOpen = open;

  return (
    <div
      ref={rootRef}
      className={`store-search ${variant === "header" ? "header-search" : "mobile-search"}${panelOpen ? " is-open" : ""}`}
    >
      <form
        action="/store"
        role="search"
        className="search-form"
        onSubmit={() => {
          remember(query);
          close();
        }}
      >
        <Search size={16} />
        <input
          ref={inputRef}
          className="input"
          type="search"
          name="q"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(-1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={variant === "header" ? "Search games, subscriptions, gift cards…" : "Search the store…"}
          aria-label="Search products"
          role="combobox"
          aria-expanded={panelOpen}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeIndex >= 0 && panelOpen ? `${listId}-opt-${activeIndex}` : undefined}
          autoComplete="off"
          spellCheck={false}
        />
        {query.length > 0 ? (
          <button
            type="button"
            className="search-clear"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              setResults([]);
              setActiveIndex(-1);
              inputRef.current?.focus();
            }}
          >
            <X size={13} />
          </button>
        ) : (
          variant === "header" && (
            <kbd className="search-kbd" aria-hidden="true">⌘K</kbd>
          )
        )}
      </form>

      {panelOpen && (
        <div className="search-panel" id={listId} role="listbox" aria-label="Search suggestions">
          {searchMode ? (
            <>
              {loading && results.length === 0 ? (
                <div className="search-skeletons" aria-hidden="true">
                  {[0, 1, 2].map((item) => (
                    <div className="search-skeleton" key={item}>
                      <span className="skeleton search-skeleton-thumb" />
                      <span className="search-skeleton-lines">
                        <span className="skeleton" />
                        <span className="skeleton short" />
                      </span>
                    </div>
                  ))}
                </div>
              ) : results.length > 0 ? (
                <>
                  <span className="search-label">Products</span>
                  {results.map((result, index) => (
                    <Link
                      key={result.id}
                      href={`/product/${result.slug}`}
                      id={`${listId}-opt-${index}`}
                      role="option"
                      aria-selected={activeIndex === index}
                      className={`search-result${activeIndex === index ? " is-active" : ""}`}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => {
                        remember(term);
                        close();
                      }}
                    >
                      <span className="search-thumb">
                        {result.image ? <img src={result.image} alt="" /> : <ShoppingBag size={16} />}
                      </span>
                      <span className="search-info">
                        <span className="search-name">{result.name}</span>
                        <span className="search-meta">{result.category}</span>
                      </span>
                      <span className="search-price">{result.price}</span>
                    </Link>
                  ))}
                  <Link
                    href={`/store?q=${encodeURIComponent(term)}`}
                    id={`${listId}-opt-${allIndex}`}
                    role="option"
                    aria-selected={activeIndex === allIndex}
                    className={`search-all${activeIndex === allIndex ? " is-active" : ""}`}
                    onMouseEnter={() => setActiveIndex(allIndex)}
                    onClick={() => {
                      remember(term);
                      close();
                    }}
                  >
                    View all results for “{term}” <ArrowRight size={13} />
                  </Link>
                </>
              ) : (
                <div className="search-empty">
                  <span className="search-empty-icon"><Search size={18} /></span>
                  <strong>No matches for “{term}”</strong>
                  <p>Try a shorter keyword, or browse the full store.</p>
                  <Link href="/store" className="btn btn-secondary btn-sm" onClick={close}>
                    Browse the store
                  </Link>
                </div>
              )}
            </>
          ) : (
            <>
              {recent.length > 0 && (
                <>
                  <div className="search-label-row">
                    <span className="search-label"><Clock size={12} /> Recent searches</span>
                    <button type="button" className="search-clear-recent" onClick={clearRecent}>Clear</button>
                  </div>
                  {recent.map((value, index) => {
                    const href = `/store?q=${encodeURIComponent(value)}`;
                    return (
                      <Link
                        key={value}
                        href={href}
                        id={`${listId}-opt-${index}`}
                        role="option"
                        aria-selected={activeIndex === index}
                        className={`search-recent${activeIndex === index ? " is-active" : ""}`}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={close}
                      >
                        <Clock size={14} />
                        <span>{value}</span>
                        <ArrowRight size={13} />
                      </Link>
                    );
                  })}
                </>
              )}
              <span className="search-label"><Flame size={12} /> Popular right now</span>
              {QUICK_LINKS.map((link, offset) => {
                const index = recent.length + offset;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    id={`${listId}-opt-${index}`}
                    role="option"
                    aria-selected={activeIndex === index}
                    className={`search-recent${activeIndex === index ? " is-active" : ""}`}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={close}
                  >
                    <span>{link.label}</span>
                    <ArrowRight size={13} />
                  </Link>
                );
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
}
