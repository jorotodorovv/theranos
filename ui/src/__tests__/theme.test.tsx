import { describe, it, expect } from "bun:test";
import React from "react";
import { renderToString } from "react-dom/server";
import { ThemeToggle } from "../components/ThemeToggle";
import { useViewTransitionTheme } from "../components/theme-toggle";
import { Navbar } from "../components/Navbar";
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
});
