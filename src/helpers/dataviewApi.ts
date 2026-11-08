import type { App } from 'obsidian';
import type { DataviewApi } from 'obsidian-dataview';

/**
 * Dataview's public `getAPI`, without bundling the whole Dataview package for
 * it (A15). Same behaviour: with an app, look the API up on the plugin; without
 * one, use the global Dataview publishes while it is enabled.
 */
export function getAPI(app?: App): DataviewApi | undefined {
  if (app) return (app as any).plugins.plugins.dataview?.api;
  // `window` does not exist in plain Node (unit tests); there is no Dataview there.
  return typeof window === 'undefined' ? undefined : (window as any).DataviewAPI;
}
