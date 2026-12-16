"use client";

import React, { useEffect, useRef, useState, useMemo } from "react";
import { useCountry } from "@/app/contextAPI/countryContext";
import { Countrydata } from "@/staticData/countryName";
import { ChevronDownIcon, GlobeIcon } from "lucide-react";

const DROPDOWN_HEIGHT = 280;

export default function CountrySelector() {
  const { country, setCountry } = useCountry();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [platforms, setPlatforms] = useState<string[]>([]);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || !country) return;
    fetch(`/api/watch-providers/list?region=${country}&mediaType=movie`)
      .then((r) => r.json())
      .then((data) => {
        const names = (data?.providers ?? []).map((p: { name: string }) => p.name);
        setPlatforms(names.slice(0, 12));
      })
      .catch(() => setPlatforms([]));
  }, [isOpen, country]);

  const selectedCountry = Countrydata.find(
    (c) => c.iso_3166_1 === country
  ) ?? Countrydata.find((c) => c.iso_3166_1 === "US");

  const filtered = useMemo(() => {
    if (!query.trim()) return Countrydata.slice(0, 200);
    const q = query.toLowerCase().trim();
    return Countrydata.filter(
      (c) =>
        c.english_name.toLowerCase().includes(q) ||
        c.native_name.toLowerCase().includes(q) ||
        c.iso_3166_1.toLowerCase().includes(q)
    );
  }, [query]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    if (isOpen) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  return (
    <div ref={dropdownRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((o) => !o)}
        className="inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-sm font-medium text-ink-200 ring-1 ring-inset ring-line-strong transition-colors hover:bg-hover hover:text-ink-0"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-label="Select country for streaming availability"
      >
        <GlobeIcon className="size-4 shrink-0 text-ink-400" aria-hidden />
        {/* Always named: it now lives only in the account menu, where a bare
            globe beside "Where you watch" didn't say where. */}
        <span className="max-w-24 truncate">
          {selectedCountry?.english_name ?? country}
        </span>
        <ChevronDownIcon
          className={`size-3.5 shrink-0 text-ink-500 transition-transform ${isOpen ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-card border border-line-strong bg-overlay shadow-lg">
          <div className="border-b border-line p-2">
            <input
              type="search"
              aria-label="Search countries"
              placeholder="Search countries"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-h-10 w-full rounded-control bg-page px-3 text-sm text-ink-0 ring-1 ring-inset ring-line-input placeholder:text-ink-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            />
          </div>
          <div
            role="listbox"
            aria-label="Countries"
            className="overflow-y-auto p-1"
            style={{ maxHeight: DROPDOWN_HEIGHT }}
          >
            {filtered.length === 0 ? (
              <p className="px-4 py-4 text-center text-sm text-ink-400">
                No countries match
              </p>
            ) : (
              filtered.slice(0, 150).map((c) => (
                <button
                  key={c.iso_3166_1}
                  type="button"
                  onClick={() => {
                    setCountry(c.iso_3166_1);
                    setIsOpen(false);
                    setQuery("");
                  }}
                  className={`flex min-h-10 w-full items-center gap-2.5 rounded-control px-3 text-left text-sm transition-colors ${
                    c.iso_3166_1 === country
                      ? "bg-active text-ink-0"
                      : "text-ink-200 hover:bg-hover hover:text-ink-0"
                  }`}
                  role="option"
                  aria-selected={c.iso_3166_1 === country}
                >
                  <span className="w-6 shrink-0 font-mono text-xs text-ink-500">
                    {c.iso_3166_1}
                  </span>
                  <span>{c.english_name}</span>
                </button>
              ))
            )}
          </div>
          {platforms.length > 0 && (
            <div className="border-t border-line px-3 py-2.5">
              <p className="mb-1 text-xs text-ink-500">
                Platforms in {selectedCountry?.english_name ?? country}
              </p>
              <p className="line-clamp-2 text-xs text-ink-300">
                {platforms.join(", ")}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
