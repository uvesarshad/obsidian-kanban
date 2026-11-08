import { Root } from 'mdast';
import { Extension as FromMarkdownExtension, fromMarkdown } from 'mdast-util-from-markdown';
import { frontmatterFromMarkdown } from 'mdast-util-frontmatter';
import { frontmatter } from 'micromark-extension-frontmatter';
import { Extension } from 'micromark-util-types';
import { StateManager } from 'src/StateManager';
import { getNormalizedPath } from 'src/helpers/renderMarkdown';

import { getLinkedPageMetadata } from './common';
import { blockidExtension, blockidFromMarkdown } from './extensions/blockid';
import { genericWrappedExtension, genericWrappedFromMarkdown } from './extensions/genericWrapped';
import { internalMarkdownLinks } from './extensions/internalMarkdownLink';
import { tagExtension, tagFromMarkdown } from './extensions/tag';
import { gfmTaskListItem, gfmTaskListItemFromMarkdown } from './extensions/taskList';
import { FileAccessor } from './helpers/parser';

export function getExtensions(stateManager: StateManager) {
  return [
    gfmTaskListItem,
    genericWrappedExtension('date', `${stateManager.getSetting('date-trigger')}{`, '}'),
    genericWrappedExtension('dateLink', `${stateManager.getSetting('date-trigger')}[[`, ']]'),
    genericWrappedExtension('time', `${stateManager.getSetting('time-trigger')}{`, '}'),
    genericWrappedExtension('embedWikilink', '![[', ']]'),
    genericWrappedExtension('wikilink', '[[', ']]'),
    tagExtension(),
    blockidExtension(),
  ];
}

/**
 * The settings that change how board text is tokenized (everything else is
 * applied after tokenizing). A cached tree is only valid under the same key.
 */
export function getTokenizerSettingsKey(stateManager: StateManager) {
  return `${stateManager.getSetting('date-trigger')}\u0000${stateManager.getSetting('time-trigger')}`;
}

// --- Vault lookups -----------------------------------------------------------
//
// These are the only parse steps that read vault state (link resolution and
// linked-page metadata). They are named so the chunked parser can run them after
// tokenizing, on fresh or cached trees, with the same effect as running them
// inline during the parse.

export type VaultLinkKind = 'wikilink' | 'embedWikilink' | 'link' | 'image';

export interface VaultLinkRef {
  kind: VaultLinkKind;
  node: Record<string, any>;
  /** The wrapped target text, for wikilinks. */
  text?: string;
}

export type VaultLinkSink = (ref: VaultLinkRef) => void;

function resolveEmbedWikilink(stateManager: StateManager, text: string, node: Record<string, any>) {
  const normalizedPath = getNormalizedPath(text);

  const file = stateManager.app.metadataCache.getFirstLinkpathDest(
    normalizedPath.root,
    stateManager.file.path
  );

  node.fileAccessor = {
    target: normalizedPath.root,
    isEmbed: true,
    stats: file?.stat,
  } as FileAccessor;
}

function resolveWikilink(stateManager: StateManager, text: string, node: Record<string, any>) {
  const normalizedPath = getNormalizedPath(text);

  const file = stateManager.app.metadataCache.getFirstLinkpathDest(
    normalizedPath.root,
    stateManager.file.path
  );

  node.fileAccessor = {
    target: normalizedPath.root,
    isEmbed: false,
  } as FileAccessor;

  if (file) {
    const metadata = getLinkedPageMetadata(stateManager, file);

    node.fileMetadata = metadata.fileMetadata;
    node.fileMetadataOrder = metadata.fileMetadataOrder;
  }
}

function resolveMarkdownLink(
  stateManager: StateManager,
  node: Record<string, any>,
  isEmbed: boolean
) {
  if (!node.url || /:\/\//.test(node.url) || !/.md$/.test(node.url)) {
    return;
  }

  const file = stateManager.app.metadataCache.getFirstLinkpathDest(
    decodeURIComponent(node.url),
    stateManager.file.path
  );

  if (isEmbed) {
    node.type = 'embedLink';
    node.fileAccessor = {
      target: decodeURIComponent(node.url),
      isEmbed: true,
      stats: file.stat,
    } as FileAccessor;
  } else {
    node.fileAccessor = {
      target: decodeURIComponent(node.url),
      isEmbed: false,
    } as FileAccessor;

    if (file) {
      const metadata = getLinkedPageMetadata(stateManager, file);

      node.fileMetadata = metadata.fileMetadata;
      node.fileMetadataOrder = metadata.fileMetadataOrder;
    }
  }
}

/**
 * Run (or re-run) the vault lookups for nodes collected by a deferred parse.
 * It first clears what an earlier run added, so a cached tree ends up exactly
 * as a fresh parse would leave it against the vault as it is now.
 */
export function resolveVaultLinks(stateManager: StateManager, refs: VaultLinkRef[]) {
  for (const ref of refs) {
    const node = ref.node;

    delete node.fileAccessor;
    delete node.fileMetadata;
    delete node.fileMetadataOrder;

    switch (ref.kind) {
      case 'embedWikilink':
        resolveEmbedWikilink(stateManager, ref.text, node);
        break;
      case 'wikilink':
        resolveWikilink(stateManager, ref.text, node);
        break;
      case 'link':
        resolveMarkdownLink(stateManager, node, false);
        break;
      case 'image':
        node.type = 'image';
        resolveMarkdownLink(stateManager, node, true);
        break;
    }
  }
}

/**
 * @param sink When given, vault lookups are not run during the parse. Each node
 * that needs one is handed to the sink instead (see resolveVaultLinks).
 */
export function getMdastExtensions(stateManager: StateManager, sink?: VaultLinkSink) {
  return [
    gfmTaskListItemFromMarkdown,
    genericWrappedFromMarkdown('date', (text, node) => {
      if (!text) return;
      node.date = text;
    }),
    genericWrappedFromMarkdown('dateLink', (text, node) => {
      if (!text) return;
      node.date = text;
    }),
    genericWrappedFromMarkdown('time', (text, node) => {
      if (!text) return;
      node.time = text;
    }),
    genericWrappedFromMarkdown('embedWikilink', (text, node) => {
      if (!text) return;
      if (sink) sink({ kind: 'embedWikilink', node, text });
      else resolveEmbedWikilink(stateManager, text, node);
    }),
    genericWrappedFromMarkdown('wikilink', (text, node) => {
      if (!text) return;
      if (sink) sink({ kind: 'wikilink', node, text });
      else resolveWikilink(stateManager, text, node);
    }),
    internalMarkdownLinks((node, isEmbed) => {
      if (sink) sink({ kind: isEmbed ? 'image' : 'link', node });
      else resolveMarkdownLink(stateManager, node, isEmbed);
    }),
    tagFromMarkdown(),
    blockidFromMarkdown(),
  ];
}

export interface BoardParseOptions {
  extensions: Extension[];
  mdastExtensions: FromMarkdownExtension[];
}

/** Options for parsing board text with vault lookups handed to `sink`. */
export function getDeferredBoardParseOptions(
  stateManager: StateManager,
  sink: VaultLinkSink
): BoardParseOptions {
  return {
    extensions: [frontmatter(['yaml']), ...getExtensions(stateManager)],
    mdastExtensions: [
      frontmatterFromMarkdown(['yaml']),
      ...(getMdastExtensions(stateManager, sink) as FromMarkdownExtension[]),
    ],
  };
}

/** Parse a whole board in one micromark pass (the original parser). */
export function parseBoardAstMonolithic(stateManager: StateManager, md: string): Root {
  return fromMarkdown(md, {
    extensions: [frontmatter(['yaml']), ...getExtensions(stateManager)],
    mdastExtensions: [frontmatterFromMarkdown(['yaml']), ...getMdastExtensions(stateManager)],
  });
}
