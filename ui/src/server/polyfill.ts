// Polyfill location for emscripten (harfbuzzjs / yoga) in Cloudflare Workers
if (typeof self !== "undefined" && !self.location) {
  try {
    (self as any).location = new URL("https://localhost/");
  } catch {
    (self as any).location = { href: "https://localhost/" };
  }
}
if (typeof globalThis !== "undefined" && !globalThis.location) {
  try {
    (globalThis as any).location = new URL("https://localhost/");
  } catch {
    (globalThis as any).location = { href: "https://localhost/" };
  }
}
export {};
