// Minimal stand-in for the parts of Obsidian's runtime library the plugin's
// logic modules import. UI classes are inert; add behaviour only when a test needs it.
import moment from 'moment';

export { moment };

export class Component {
  load() {}
  unload() {}
  addChild<T>(c: T) {
    return c;
  }
  removeChild<T>(c: T) {
    return c;
  }
  register() {}
  registerEvent() {}
}
export class App {}
export class Modal {
  contentEl: any = { empty() {}, addClass() {} };
  modalEl: any = { addClass() {} };
  constructor(public app: any) {}
  open() {
    (this as any).onOpen?.();
  }
  close() {
    (this as any).onClose?.();
  }
}
export class Menu {
  addItem() {
    return this;
  }
  addSeparator() {
    return this;
  }
  showAtPosition() {}
}
export class Setting {}
export class TFile {}
export class TFolder {}
export class Vault {}
export class MarkdownView {}
export const Keymap = { isModEvent: () => false };
export const Platform = { isMobile: false, isDesktop: true };

export function debounce<T extends (...args: any[]) => any>(fn: T) {
  return fn;
}
export function setIcon() {}
export function htmlToMarkdown(s: string) {
  return s;
}
export function getLinkpath(s: string) {
  return s.split('#')[0];
}
export function parseLinktext(s: string) {
  const [path, subpath] = s.split('#');
  return { path, subpath: subpath ? '#' + subpath : '' };
}
export function parseYaml(s: string) {
  return JSON.parse(s || '{}');
}
export function stringifyYaml(o: any) {
  return JSON.stringify(o) + '\n';
}
export const MarkdownRenderer = {};
export type EditorPosition = any;
export type Editor = any;
export type EditorSuggestContext = any;
export type Stat = any;
