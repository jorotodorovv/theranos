import { describe, it, expect } from "bun:test";
import React from "react";
import { renderToString } from "react-dom/server";
import { ThemeToggle } from "../components/ThemeToggle";
import { useViewTransitionTheme } from "../components/theme-toggle";
import { Navbar } from "../components/Navbar";
import { EvidenceDeck } from "../components/EvidenceDeck";
import { ForensicInspectorDrawer } from "../components/ForensicInspectorDrawer";
import { hydrateTracksFromDb, TRACK_DEFINITIONS } from "../utils/exhibitTypes";
import { getInitialTheme } from "../hooks/useTheme";
import fs from "fs";
import path from "path";

describe("ThemeToggle and Dark Mode Support", () => {
  it("renders ThemeToggle with accessibility attributes", () => {
    const html = renderToString(<ThemeToggle />);
    expect(html).toContain("aria-label=");
    expect(html).toContain("title=");
    expect(html).toContain("rounded-full");
    expect(html).toContain("glass-card");
  });

  it("renders light mode state by default with moon icon", () => {
    const mockThemeState = {
      theme: 'light' as const,
      toggleTheme: () => {},
      setTheme: () => {},
      isDark: false,
    };
    const html = renderToString(<ThemeToggle themeState={mockThemeState} />);
    expect(html).toContain('Switch to dark mode');
    expect(html).toContain('aria-label="Switch to dark mode"');
  });

  it("renders dark mode state with sun icon and light switch prompt", () => {
    const mockThemeState = {
      theme: 'dark' as const,
      toggleTheme: () => {},
      setTheme: () => {},
      isDark: true,
    };
    const html = renderToString(<ThemeToggle themeState={mockThemeState} />);
    expect(html).toContain('Switch to light mode');
    expect(html).toContain('aria-label="Switch to light mode"');
  });

  it("integrates ThemeToggle into Navbar", () => {
    const html = renderToString(
      <Navbar
        searchQuery=""
        setSearchQuery={() => {}}
        selectedActors={[]}
        onToggleActor={() => {}}
        onClearActors={() => {}}
        selectedExhibitTypes={[]}
        onToggleExhibitType={() => {}}
        onClearExhibitTypes={() => {}}
        selectedTrack="all"
        setSelectedTrack={() => {}}
        actorProfiles={[]}
        totals={{ records: 120, cards: 80, exhibits: 45 }}
        actorScopeRecords={120}
      />
    );
    expect(html).toContain('aria-label="Switch to dark mode"');
    expect(html).toContain('https://x.com/georgizhtodorov');
    expect(html).toContain('@georgizhtodorov');
  });

  it("detects stored theme from localStorage in getInitialTheme", () => {
    const originalLocalStorage = globalThis.localStorage;
    const store: Record<string, string> = { theme: 'dark' };
    globalThis.localStorage = {
      getItem: (key: string) => store[key] ?? null,
      setItem: (key: string, val: string) => { store[key] = val; },
      removeItem: (key: string) => { delete store[key]; },
      clear: () => {},
      length: 1,
      key: () => null,
    };

    expect(getInitialTheme()).toBe('dark');

    store.theme = 'light';
    expect(getInitialTheme()).toBe('light');

    globalThis.localStorage = originalLocalStorage;
  });

  it("configures tailwind.config.js for class-based dark mode", () => {
    const tailwindConfigPath = path.resolve(__dirname, "../../tailwind.config.js");
    const tailwindConfigContent = fs.readFileSync(tailwindConfigPath, "utf-8");
    expect(tailwindConfigContent).toContain('darkMode: "class"');
  });

  it("defines dark mode glassmorphic and bubble styles in index.css", () => {
    const indexCssPath = path.resolve(__dirname, "../index.css");
    const css = fs.readFileSync(indexCssPath, "utf-8");
    expect(css).toContain(".dark .glass-panel");
    expect(css).toContain(".dark .glass-card");
    expect(css).toContain(".dark .bubble-sunny");
    expect(css).toContain(".dark mark.search-hit");
  });

  it("includes dark mode script in index.html to prevent FOUC", () => {
    const indexPath = path.resolve(__dirname, "../../index.html");
    const html = fs.readFileSync(indexPath, "utf-8");
    expect(html).toContain("prefers-color-scheme: dark");
    expect(html).toContain("document.documentElement.classList.add('dark')");
    expect(html).toContain("dark:bg-zinc-950");
  });

  it("exports theme-toggle and useViewTransitionTheme from components/theme-toggle", async () => {
    const mod = await import("../components/theme-toggle");
    expect(typeof mod.ThemeToggle).toBe("function");
    expect(typeof mod.useViewTransitionTheme).toBe("function");
  });

  it("defines view transition reveal-circle keyframe animation and transition suppression in index.css", () => {
    const indexCssPath = path.resolve(__dirname, "../index.css");
    const css = fs.readFileSync(indexCssPath, "utf-8");
    expect(css).toContain("html.theme-transitioning");
    expect(css).toContain("transition: none !important");
    expect(css).toContain("::view-transition-old(root)");
    expect(css).toContain("::view-transition-new(root)");
    expect(css).toContain("reveal-circle");
    expect(css).toContain("clip-path: circle");
  });

  it("synchronously updates root theme class inside startViewTransition and cleans up theme-transitioning on finish", async () => {
    const originalDocument = globalThis.document;
    const classes = new Set<string>(["light"]);
    const styleProps: Record<string, string> = {};
    let finishCallback: (() => void) | null = null;
    let classDuringTransitionCallback: string[] = [];

    globalThis.document = {
      documentElement: {
        classList: {
          add: (...tokens: string[]) => tokens.forEach((t) => classes.add(t)),
          remove: (...tokens: string[]) => tokens.forEach((t) => classes.delete(t)),
          contains: (t: string) => classes.has(t),
        },
        style: {
          colorScheme: "light",
          setProperty: (k: string, v: string) => {
            styleProps[k] = v;
          },
        },
      },
      startViewTransition: (cb: () => void) => {
        cb();
        classDuringTransitionCallback = Array.from(classes);
        return {
          finished: {
            finally: (fn: () => void) => {
              finishCallback = fn;
            },
          },
        };
      },
    } as any;

    try {
      let state: ReturnType<typeof useViewTransitionTheme> | null = null;
      function Harness() {
        state = useViewTransitionTheme();
        return null;
      }
      renderToString(<Harness />);
      expect(state).not.toBeNull();

      state!.toggleTheme();
      expect(classDuringTransitionCallback).toContain("dark");
      expect(classDuringTransitionCallback).toContain("theme-transitioning");
      expect(classDuringTransitionCallback).not.toContain("light");
      expect((globalThis.document.documentElement.style as any).colorScheme).toBe("dark");

      expect(typeof finishCallback).toBe("function");
      finishCallback!();
      expect(classes.has("theme-transitioning")).toBe(false);
      expect(classes.has("dark")).toBe(true);
    } finally {
      globalThis.document = originalDocument;
    }
  });

  it("layers glass utilities in index.css so dark utility borders and hover borders are never overridden", () => {
    const indexCssPath = path.resolve(__dirname, "../index.css");
    const css = fs.readFileSync(indexCssPath, "utf-8");
    const layerStart = css.indexOf("@layer components {");
    expect(layerStart).toBeGreaterThan(-1);
    const panelPos = css.indexOf(".dark .glass-panel", layerStart);
    const cardPos = css.indexOf(".dark .glass-card", layerStart);
    const hoverPos = css.indexOf(".dark :where(.glass-card):hover", layerStart);
    expect(panelPos).toBeGreaterThan(layerStart);
    expect(cardPos).toBeGreaterThan(layerStart);
    expect(hoverPos).toBeGreaterThan(layerStart);
    expect(css).toContain("rgba(31, 33, 41, 0.9)");
  });

  it("hydrates legacy DB tracks with dark-mode utility classes without losing existing ones", () => {
    const originalRegulatory = { ...TRACK_DEFINITIONS.regulatory };
    try {
      hydrateTracksFromDb([
        {
          id: "regulatory",
          label: "Regulatory & Audits",
          shortLabel: "Regulatory",
          badgeClass: "bg-amber-50 border-amber-200 text-amber-800",
          cardBadgeClass: "bg-violet-50/80 border-violet-200/70 text-violet-700",
          hoverBorderClass: "hover:border-violet-500/60",
          barColor: "#f59e0b",
          sortOrder: 2,
        },
      ]);

      expect(TRACK_DEFINITIONS.regulatory.badgeClass).toContain("dark:bg-violet-400/10");
      expect(TRACK_DEFINITIONS.regulatory.badgeClass).toContain("dark:text-violet-300");
      expect(TRACK_DEFINITIONS.regulatory.cardBadgeClass).toContain("dark:border-violet-400/20");
      expect(TRACK_DEFINITIONS.regulatory.hoverBorderClass).toContain("dark:hover:border-violet-400/45");
    } finally {
      TRACK_DEFINITIONS.regulatory = originalRegulatory;
    }
  });

  it("renders harmonized dark mode classes in EvidenceDeck track cards and switch buttons", () => {
    const html = renderToString(
      <EvidenceDeck
        cards={[]}
        trackTotals={{
          public_representation: { records: 10, cards: 5, exhibits: 2 },
          regulatory: { records: 8, cards: 4, exhibits: 2 },
          private_reality: { records: 12, cards: 6, exhibits: 3 },
        }}
        onSelectCard={() => {}}
        selectedTrack="public_representation"
      />
    );

    expect(html).toContain("dark:bg-[#191d24]");
    expect(html).toContain("dark:bg-violet-400/10");
    expect(html).toContain("dark:border-violet-400/25");
    expect(html).toContain("dark:bg-rose-400/10");
  });

  it("renders dark-mode text, attachment badges, and matching iMessage SVG tail fills in ForensicInspectorDrawer", () => {
    const docHtml = renderToString(
      <ForensicInspectorDrawer
        onClose={() => {}}
        data={{
          exhibit: "TX-900",
          page: 12,
          title: "Standalone Court Filing",
          text: "Filing excerpt",
          from: "Elizabeth Holmes",
          to: "Board",
          channel: "document",
          track: "regulatory",
        }}
      />
    );
    expect(docHtml).toContain("dark:text-zinc-100");
    expect(docHtml).toContain("dark:bg-[#0d0e13]/90");

    const emailWithAttachmentHtml = renderToString(
      <ForensicInspectorDrawer
        onClose={() => {}}
        data={{
          exhibit: "TX-143",
          page: 3,
          title: "Financial projections",
          text: "See attached workbook.",
          from: "Elizabeth Holmes",
          to: "Sunny Balwani",
          channel: "email",
          track: "private_reality",
          attachment: {
            filename: "model.xlsx",
            url: "attachments/model.xlsx",
            type: "xlsx",
            size: "120 KB",
          },
        }}
      />
    );
    expect(emailWithAttachmentHtml).toContain("dark:text-zinc-100");
    expect(emailWithAttachmentHtml).toContain("dark:bg-emerald-500/20");

    const chatHtml = renderToString(
      <ForensicInspectorDrawer
        onClose={() => {}}
        data={{
          exhibit: "TX-5387",
          page: 1,
          title: "iMessage session",
          text: "First",
          from: "Elizabeth Holmes",
          to: "Sunny Balwani",
          channel: "imessage",
          track: "private_reality",
          messages: [
            {
              from: "Elizabeth Holmes",
              to: ["Sunny Balwani"],
              timestamp_utc: "2015-01-01T10:00:00Z",
              display_time: "Jan 1, 2015 • 10:00 AM",
              text: "Outgoing message",
              page: 1,
            },
            {
              from: "Sunny Balwani",
              to: ["Elizabeth Holmes"],
              timestamp_utc: "2015-01-01T10:01:00Z",
              display_time: "Jan 1, 2015 • 10:01 AM",
              text: "Incoming message",
              page: 1,
            },
          ],
        }}
      />
    );
    expect(chatHtml).toContain("dark:fill-[#1462cc]");
    expect(chatHtml).toContain("dark:fill-[#26272e]");
  });
});
