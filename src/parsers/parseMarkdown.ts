import { fromMarkdown } from 'mdast-util-from-markdown';
import { parseYaml } from 'obsidian';
import { KanbanSettings, settingKeyLookup } from 'src/Settings';
import { StateManager } from 'src/StateManager';

import { BoardPieceCache, parseBoardAstChunked } from './chunkedParse';
import { frontmatterKey } from './common';
import { getExtensions, getMdastExtensions, parseBoardAstMonolithic } from './markdownExtensions';

function extractFrontmatter(md: string) {
  let frontmatterStart = -1;
  let openDashCount = 0;

  for (let i = 0, len = md.length; i < len; i++) {
    if (openDashCount < 3) {
      if (md[i] === '-') {
        openDashCount++;
        continue;
      } else {
        throw new Error('Error parsing frontmatter');
      }
    }

    if (frontmatterStart < 0) frontmatterStart = i;

    if (md[i] === '-' && /[\r\n]/.test(md[i - 1]) && md[i + 1] === '-' && md[i + 2] === '-') {
      return parseYaml(md.slice(frontmatterStart, i - 1).trim());
    }
  }
}

function extractSettingsFooter(md: string) {
  let hasEntered = false;
  let openTickCount = 0;
  let settingsEnd = -1;

  for (let i = md.length - 1; i >= 0; i--) {
    if (!hasEntered && /[`%\n\r]/.test(md[i])) {
      if (md[i] === '`') {
        openTickCount++;

        if (openTickCount === 3) {
          hasEntered = true;
          settingsEnd = i - 1;
        }
      }
      continue;
    } else if (!hasEntered) {
      return {};
    }

    if (md[i] === '`' && md[i - 1] === '`' && md[i - 2] === '`' && /[\r\n]/.test(md[i - 3])) {
      return JSON.parse(md.slice(i + 1, settingsEnd).trim());
    }
  }
}

function parseBoardSettings(stateManager: StateManager, md: string) {
  const mdFrontmatter = extractFrontmatter(md);
  const mdSettings = extractSettingsFooter(md);
  const settings = { ...mdSettings };
  const fileFrontmatter: Record<string, any> = {};

  Object.keys(mdFrontmatter).forEach((key) => {
    if (key === frontmatterKey) {
      const val = mdFrontmatter[key] === 'basic' ? 'board' : mdFrontmatter[key];
      settings[key] = val;
      fileFrontmatter[key] = val;
    } else if (settingKeyLookup.has(key as keyof KanbanSettings)) {
      settings[key] = mdFrontmatter[key];
    } else {
      fileFrontmatter[key] = mdFrontmatter[key];
    }
  });

  stateManager.compileSettings(settings);

  return { settings, frontmatter: fileFrontmatter };
}

/**
 * Parse board markdown. Uses the chunked parser (see chunkedParse.ts), which
 * yields the same tree as one micromark pass over the whole board but scales
 * linearly with board size. Pass the board's piece cache to skip re-tokenizing
 * parts of the board that did not change since the last parse.
 */
export function parseMarkdown(stateManager: StateManager, md: string, cache?: BoardPieceCache) {
  const { settings, frontmatter } = parseBoardSettings(stateManager, md);

  return {
    settings,
    frontmatter,
    ast: parseBoardAstChunked(stateManager, md, cache),
  };
}

/**
 * The original single-pass parse. Kept as the chunked parser's fallback for
 * boards it cannot split safely, and as the reference the tests compare to.
 */
export function parseMarkdownMonolithic(stateManager: StateManager, md: string) {
  const { settings, frontmatter } = parseBoardSettings(stateManager, md);

  return {
    settings,
    frontmatter,
    ast: parseBoardAstMonolithic(stateManager, md),
  };
}

export function parseFragment(stateManager: StateManager, md: string) {
  return fromMarkdown(md, {
    extensions: getExtensions(stateManager),
    mdastExtensions: getMdastExtensions(stateManager),
  });
}
