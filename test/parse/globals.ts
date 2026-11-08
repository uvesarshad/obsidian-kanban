// Obsidian augments the global scope and Array.prototype before plugins load.
// The parser modules rely on a few of those at import time, so this file must
// be imported before anything from src/.
const g = globalThis as any;

if (!g.window) g.window = g;
if (!g.localStorage) g.localStorage = { getItem: (): null => null };
if (!g.activeWindow) g.activeWindow = g;
if (!g.app) {
  g.app = {
    plugins: { enabledPlugins: new Set(), plugins: {} },
    vault: { getConfig: (k: string) => (k === 'useTab' ? true : 4) },
  };
}

const proto = Array.prototype as any;
if (!proto.first) {
  Object.defineProperty(proto, 'first', {
    value: function () {
      return this[0];
    },
    configurable: true,
  });
  Object.defineProperty(proto, 'last', {
    value: function () {
      return this[this.length - 1];
    },
    configurable: true,
  });
  Object.defineProperty(proto, 'remove', {
    value: function (x: unknown) {
      const i = this.indexOf(x);
      if (i >= 0) this.splice(i, 1);
    },
    configurable: true,
  });
}

export {};
