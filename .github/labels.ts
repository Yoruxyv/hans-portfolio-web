// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
export const labelMetadata = {
  enhancement: ['a2eeef', 'New functionality or improvement'],
  bug: ['d73a4a', 'Something is not working correctly'],
  documentation: ['0075ca', 'Documentation changes'],
  performance: ['5319e7', 'Measured performance improvement'],
  refactor: ['c5def5', 'Internal restructuring without behavior changes'],
  maintenance: ['fef2c0', 'Repository maintenance'],
  ci: ['1d76db', 'Continuous integration changes'],
  testing: ['bfdadc', 'Test coverage or test infrastructure'],
  build: ['d4c5f9', 'Build system or dependency changes'],
  style: ['ededed', 'Formatting or style-only changes'],
  revert: ['b60205', 'Reverts a previous change'],
  'area:frontend': ['e99695', 'Portfolio interface and browser code'],
  'area:content': ['f9d0c4', 'Editorial content and public assets'],
  'area:data-sync': ['0e8a16', 'Public data synchronization and contributions'],
  'area:animation': ['8250df', 'Sky and painting animation'],
  'area:accessibility': ['f143ab', 'Accessibility and keyboard interaction'],
  'area:testing': ['006b75', 'Test suites and configuration'],
  'area:ci': ['fbca04', 'GitHub workflows and automation'],
  'area:documentation': ['c2e0c6', 'Repository guides and documentation'],
} as const;

type ManagedLabel = keyof typeof labelMetadata;
const categories = new Map<string, ManagedLabel>([
  ['feat', 'enhancement'],
  ['fix', 'bug'],
  ['docs', 'documentation'],
  ['perf', 'performance'],
  ['refactor', 'refactor'],
  ['chore', 'maintenance'],
  ['ci', 'ci'],
  ['test', 'testing'],
  ['build', 'build'],
  ['style', 'style'],
  ['revert', 'revert'],
]);
const paths: [ManagedLabel, RegExp][] = [
  ['area:frontend', /^src\/(?:components|pages|styles|browser)\//],
  ['area:content', /^src\/(?:content|evidence)\/|^public\//],
  [
    'area:data-sync',
    /^(?:scripts\/github\/(?!(?:profile|activity)\/sync\.ts$)|src\/contributions\/)/,
  ],
  ['area:animation', /^src\/sky\//],
  ['area:accessibility', /^src\/browser\/dialogs\.ts$|^tests\/e2e\//],
  ['area:testing', /^(?:tests\/|playwright\.config|vitest\.config)/],
  ['area:ci', /^(?:\.github\/|scripts\/)/],
  ['area:documentation', /^README(?:\.(?:id|zh-CN))?\.md$|^docs\//],
];

type File = { filename: string; previous_filename?: string };
type Repo = { owner: string; repo: string };
type Issue = Repo & { issue_number: number };
type Label = { name: string; color: string; description: string | null };
type Metadata = Pick<Label, 'color'> & { description: string };
type Rest = {
  pulls: {
    listFiles: (
      input: Repo & { pull_number: number; per_page: number },
    ) => Promise<{ data: File[] }>;
  };
  issues: {
    listLabelsOnIssue: (
      input: Issue & { per_page: number },
    ) => Promise<{ data: { name: string }[] }>;
    listLabelsForRepo(input: Repo & { per_page: number }): Promise<{ data: Label[] }>;
    createLabel(input: Repo & { name: string } & Metadata): Promise<unknown>;
    updateLabel(input: Repo & { name: string } & Metadata): Promise<unknown>;
    addLabels(input: Issue & { labels: string[] }): Promise<unknown>;
    removeLabel(input: Issue & { name: string }): Promise<unknown>;
  };
};
type GitHub = {
  rest: Rest;
  paginate<T, P>(
    operation: (parameters: P) => Promise<{ data: T[] }>,
    parameters: P,
  ): Promise<T[]>;
};
type Context = {
  repo: Repo;
  issue: { number: number };
  payload: { pull_request: { number: number; changed_files: number; title: string } };
};

/** Consider both sides of renames and remove only labels owned by this automation. */
export function labelChanges(title: string, files: File[], current: Set<string>) {
  const type = /^([a-z]+)(?:\([a-z0-9/-]+\))?!?: /.exec(title)?.[1] ?? '';
  const feature = categories.get(type);
  const desired = new Set<string>(feature ? [feature] : []);
  for (const [label, pattern] of paths) {
    if (
      files.some(
        (file) =>
          pattern.test(file.filename) || pattern.test(file.previous_filename ?? ''),
      )
    )
      desired.add(label);
  }
  return {
    add: [...desired].filter((label) => !current.has(label)),
    remove: [...current].filter(
      (label) => Object.hasOwn(labelMetadata, label) && !desired.has(label),
    ),
  };
}

/** Create missing managed labels and reconcile their metadata in the target repository. */
export async function reconcileLabels({
  github,
  repo,
}: {
  github: Pick<GitHub, 'paginate'> & {
    rest: {
      issues: Pick<Rest['issues'], 'listLabelsForRepo' | 'createLabel' | 'updateLabel'>;
    };
  };
  repo: Repo;
}) {
  const list = () =>
    github.paginate(github.rest.issues.listLabelsForRepo, { ...repo, per_page: 100 });
  const existing = new Map((await list()).map((label) => [label.name, label]));
  for (const [name, [color, description]] of Object.entries(labelMetadata)) {
    const input = { ...repo, name, color, description };
    const current =
      existing.get(name) ??
      (await createOrReadLabel(name, list, () =>
        github.rest.issues.createLabel(input),
      ));
    if (!current) continue;
    if (current.color.toLowerCase() !== color || current.description !== description)
      await github.rest.issues.updateLabel(input);
  }
}

async function createOrReadLabel(
  name: string,
  list: () => Promise<Label[]>,
  create: () => Promise<unknown>,
) {
  try {
    await create();
  } catch (error) {
    if (status(error) !== 422) throw error;
    const current = (await list()).find((label) => label.name === name);
    if (!current) throw error;
    return current;
  }
  return undefined;
}

function status(error: unknown) {
  return error && typeof error === 'object' && 'status' in error
    ? error.status
    : undefined;
}

/** Reject incomplete file inventories before changing labels on the event's pull request. */
export async function applyLabels({
  github,
  context,
}: {
  github: GitHub;
  context: Context;
}) {
  const request = { ...context.repo, issue_number: context.issue.number };
  const pull = context.payload.pull_request;
  // Keep the Octokit methods intact so paginate can read their endpoint metadata.
  const files = await github.paginate(github.rest.pulls.listFiles, {
    ...context.repo,
    pull_number: pull.number,
    per_page: 100,
  });
  if (
    files.length !== pull.changed_files ||
    new Set(files.map((file) => file.filename)).size !== pull.changed_files
  )
    throw new Error('GitHub did not return the complete changed-file list.');
  const current = new Set(
    (
      await github.paginate(github.rest.issues.listLabelsOnIssue, {
        ...request,
        per_page: 100,
      })
    ).map((label) => label.name),
  );
  const changes = labelChanges(pull.title, files, current);
  await reconcileLabels({ github, repo: context.repo });
  for (const label of changes.add) {
    await github.rest.issues.addLabels({ ...request, labels: [label] });
  }
  for (const label of changes.remove) {
    try {
      await github.rest.issues.removeLabel({ ...request, name: label });
    } catch (error) {
      if (status(error) !== 404) throw error;
    }
  }
}
