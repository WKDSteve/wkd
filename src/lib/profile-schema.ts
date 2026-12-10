// The JSON Schema of the page profile (`.wkd.json`), built from the same
// constants validateProfile() checks against, so the two cannot drift apart:
// an editor that follows `"$schema"` suggests exactly the fields, blocks and
// tiles this build accepts. The site serves it at PROFILE_SCHEMA_URL
// (src/pages/schema/wkd-profile.v1.json.ts); test/profile-schema.test.ts holds
// the schema and the check against each other.
//
// What the schema cannot say: which blocks and tiles a page has depends on the
// kind of the repository (a plugin or an app), which the file does not state.
// The descriptions name those limits, the build still enforces them.

import {
  ASKED_BLOCKS,
  BLOCKS,
  COMMAND_TAG_RE,
  COMMIT_TYPE_RE,
  type COMMITS_FIELDS,
  COMMITS_MAX,
  type CORE_FIELDS,
  DIAGRAM_ALT_MAX,
  type DIAGRAM_FIELDS,
  DIAGRAM_FILE_MAX,
  DIAGRAM_FILE_RE,
  DIAGRAM_TEXT_RE,
  DIAGRAM_TITLE_MAX,
  DIAGRAMS_MAX,
  DOCS_EXCLUDE_RE,
  type DOCS_FIELDS,
  DOCS_FIRST_RE,
  type EXCERPT_FIELDS,
  EXCERPT_SECTION_MAX,
  type HEAD_FIELDS,
  PAGE_BLOCKS,
  type PROFILE_FIELDS,
  PROFILE_SCHEMA_URL,
  PROFILE_VERSION,
  RELATED_MAX,
  RELATED_NAME_RE,
  TILE_KINDS,
  TILES,
} from './profile.ts';

type Schema = Record<string, unknown>;

const appBlocks: readonly string[] = PAGE_BLOCKS.app;
const pluginOnlyBlocks = BLOCKS.filter((b) => !appBlocks.includes(b));
const tilesOf = (kind: 'plugin' | 'app'): string[] =>
  Object.entries(TILE_KINDS)
    .filter(([, k]) => k === kind)
    .map(([t]) => t);

function blockList(description: string): Schema {
  return {
    description: `${description} Blocks: ${BLOCKS.join(', ')}. The page of an app, a web variant or a kit has no ${pluginOnlyBlocks.join(', ')}. Shown only when the profile asks for them (names them in order, end or highlight, or gives their section): ${ASKED_BLOCKS.join(', ')}; excerpt and related need their section.`,
    type: 'array',
    items: { enum: [...BLOCKS] },
    uniqueItems: true,
  };
}

function stringList(re: RegExp, description: string): Schema {
  return {
    description,
    type: 'array',
    items: { type: 'string', pattern: re.source },
    uniqueItems: true,
  };
}

/** The schema of profile version PROFILE_VERSION, as the site publishes it. */
export function profileSchema(): Schema {
  const properties: Record<(typeof PROFILE_FIELDS)[number], Schema> = {
    $schema: {
      description: 'This schema, so an editor can check the file while it is written.',
      const: PROFILE_SCHEMA_URL,
    },
    version: { description: 'The format of the profile; required.', const: PROFILE_VERSION },
    order: blockList(
      'Blocks placed first, in this order; every other block follows in its usual order.',
    ),
    end: blockList(
      'Blocks moved to the end, in this order. A block has one place: not in order and end.',
    ),
    hide: blockList('Blocks left out; a hidden block cannot be placed or highlighted.'),
    highlight: blockList('Blocks made prominent.'),
    tiles: {
      description: `The tiles of the block "tiles", in this order; without it the default of the kind. Only a plugin has ${tilesOf('plugin').join(', ')}; only an app has ${tilesOf('app').join(', ')}.`,
      type: 'array',
      items: { enum: [...TILES] },
      uniqueItems: true,
      minItems: 1,
    },
    head: {
      description: 'Parts of the head of the page.',
      type: 'object',
      additionalProperties: false,
      properties: {
        statusNote: {
          description: 'false hides the status sentence of the README.',
          type: 'boolean',
        },
        help: { description: 'false hides the :help link (plugins only).', type: 'boolean' },
      } satisfies Record<(typeof HEAD_FIELDS)[number], Schema>,
    },
    commits: {
      description: 'The recent commits of the page.',
      type: 'object',
      additionalProperties: false,
      properties: {
        limit: {
          description: `How many recent commits, 1 to ${COMMITS_MAX}.`,
          type: 'integer',
          minimum: 1,
          maximum: COMMITS_MAX,
        },
        types: {
          ...stringList(
            COMMIT_TYPE_RE,
            'Only commits of these conventional types (feat, fix, ...).',
          ),
          minItems: 1,
        },
      } satisfies Record<(typeof COMMITS_FIELDS)[number], Schema>,
    },
    docs: {
      description: 'The files of docs/ the page lists.',
      type: 'object',
      additionalProperties: false,
      properties: {
        exclude: stringList(
          DOCS_EXCLUDE_RE,
          'Files of docs/ not listed: names, * for any run of characters.',
        ),
        first: stringList(
          DOCS_FIRST_RE,
          'Files of docs/ listed first, the way in; each must exist and not be excluded.',
        ),
      } satisfies Record<(typeof DOCS_FIELDS)[number], Schema>,
    },
    diagrams: {
      description: `The diagrams of the block "diagrams", in this order: Mermaid files of the repository, drawn at build time (a picture in the modern skin, text in the TUI skin). At most ${DIAGRAMS_MAX}. A file that is missing or cannot be drawn costs only its diagram (a warning in the build).`,
      type: 'array',
      minItems: 1,
      maxItems: DIAGRAMS_MAX,
      items: {
        type: 'object',
        required: ['file', 'title', 'alt'],
        additionalProperties: false,
        properties: {
          file: {
            description:
              'The Mermaid file, relative to the folder of .wkd.json, with / between the parts (docs/diagrams/flow.mmd); no part starts with a dot. Listed once.',
            type: 'string',
            pattern: DIAGRAM_FILE_RE.source,
            maxLength: DIAGRAM_FILE_MAX,
          },
          title: {
            description: 'The caption: one line of plain text (no <).',
            type: 'string',
            pattern: DIAGRAM_TEXT_RE.source,
            maxLength: DIAGRAM_TITLE_MAX,
          },
          alt: {
            description:
              'The text alternative: what the diagram says, in a sentence or two of plain text on one line (no <).',
            type: 'string',
            pattern: DIAGRAM_TEXT_RE.source,
            maxLength: DIAGRAM_ALT_MAX,
          },
        } satisfies Record<(typeof DIAGRAM_FIELDS)[number], Schema>,
      },
    },
    core: {
      description:
        'The block "core" (plugins only): one command of the vimdoc and the sentence that describes it there. A plugin page shows it whenever the vimdoc has a command; the section picks another one, hide takes it off.',
      type: 'object',
      additionalProperties: false,
      properties: {
        command: {
          description:
            'The help tag of the command (":Git", ":File-new"); it must be a *tag* of doc/*.txt. Without it the first command of the main help file.',
          type: 'string',
          pattern: COMMAND_TAG_RE.source,
        },
      } satisfies Record<(typeof CORE_FIELDS)[number], Schema>,
    },
    excerpt: {
      description:
        'The block "excerpt": a section of the README, shown as plain text (no markup of the README reaches the page). Giving the section shows the block.',
      type: 'object',
      required: ['section'],
      additionalProperties: false,
      properties: {
        section: {
          description:
            'The heading of the section as the README reads it, without the #s and without markup ("Why no bundled rules"); it must exist.',
          type: 'string',
          pattern: DIAGRAM_TEXT_RE.source,
          maxLength: EXCERPT_SECTION_MAX,
        },
      } satisfies Record<(typeof EXCERPT_FIELDS)[number], Schema>,
    },
    related: {
      description: `The block "related": entries of the registry that belong with this one without a code connection (a sibling app, an alternative), in this order; at most ${RELATED_MAX}. Each must be in the registry and not this repository. Giving the list shows the block.`,
      type: 'array',
      items: { type: 'string', pattern: RELATED_NAME_RE.source },
      uniqueItems: true,
      minItems: 1,
      maxItems: RELATED_MAX,
    },
  };
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: PROFILE_SCHEMA_URL,
    title: `wkd page profile (.wkd.json), version ${PROFILE_VERSION}`,
    description:
      'Cuts the page of a repository on the wkd site to size: which blocks come first, last, highlighted or not at all, and a few settings of single blocks. The site build checks the same rules and fails on any mistake.',
    type: 'object',
    required: ['version'],
    additionalProperties: false,
    properties,
  };
}
