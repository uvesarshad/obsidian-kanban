// Bench-only stand-in for 'obsidian': the shared test stub plus the classes the
// parser's import graph subclasses, and a frontmatter-capable parseYaml.
export * from '../../stubs/obsidian';
export { parseSimpleYaml as parseYaml } from '../obsidianMock';

class Inert {}
export class DropdownComponent extends Inert {}
export class EditorSuggest extends Inert {}
export class HoverPopover extends Inert {}
export class Plugin extends Inert {}
export class PluginSettingTab extends Inert {}
export class TextFileView extends Inert {}
export class ToggleComponent extends Inert {}
export class WorkspaceLeaf extends Inert {}
