// The parser imports src/helpers and src/components/helpers, which pull in UI
// modules that subclass Obsidian classes the shared stub does not provide. This
// extends the shared stub with inert classes for those names (and a parseYaml
// that reads simple `key: value` frontmatter), so parser tests load without
// changing the shared stub. Use from a test file with:
//   vi.mock('obsidian', async (orig) => withExtraObsidianClasses(await orig()));
// (vi.mock is hoisted, so import withExtraObsidianClasses normally.)

class Inert {}

const extraClasses = [
  'DropdownComponent',
  'EditorSuggest',
  'HoverPopover',
  'Plugin',
  'PluginSettingTab',
  'TextFileView',
  'ToggleComponent',
  'WorkspaceLeaf',
];

/** Enough YAML for board frontmatter: `key: value` lines, `#` comments, or JSON. */
export function parseSimpleYaml(src: string) {
  const s = src.trim();
  if (!s) return {};
  if (s.startsWith('{')) return JSON.parse(s);

  const out: Record<string, unknown> = {};
  for (const raw of s.split(/\r\n|\r|\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf(':');
    if (i < 0) throw new Error('Bad frontmatter line: ' + line);
    out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return out;
}

export function withExtraObsidianClasses(stub: unknown) {
  const mock: Record<string, unknown> = { ...(stub as Record<string, unknown>) };
  for (const name of extraClasses) {
    if (!(name in mock)) mock[name] = class extends Inert {};
  }
  mock.parseYaml = parseSimpleYaml;
  return mock;
}
