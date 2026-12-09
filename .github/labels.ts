const categories = new Map([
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
const paths: [string, RegExp][] = [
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
  ['area:documentation', /^README\.md$|^docs\//],
];

type File = { filename: string; previous_filename?: string };
type Repo = { owner: string; repo: string };
type Issue = Repo & { issue_number: number };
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
    createLabel(input: Repo & { name: string; color: string }): Promise<unknown>;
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

export function labelChanges(title: string, files: File[], current: Set<string>) {
  const type = /^([a-z]+)(?:\([a-z0-9/-]+\))?!?: /.exec(title)?.[1] ?? '';
  const feature = categories.get(type);
  const desired = new Set(feature ? [feature] : []);
  for (const [label, pattern] of paths) {
    if (
      files.some(
        (file) =>
          pattern.test(file.filename) || pattern.test(file.previous_filename ?? ''),
      )
    )
      desired.add(label);
  }
  const managed = new Set([...categories.values(), ...paths.map(([label]) => label)]);
  return {
    add: [...desired].filter((label) => !current.has(label)),
    remove: [...current].filter((label) => managed.has(label) && !desired.has(label)),
  };
}

function status(error: unknown) {
  return error && typeof error === 'object' && 'status' in error
    ? error.status
    : undefined;
}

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
  if (files.length !== pull.changed_files)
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
  for (const label of changes.add) {
    try {
      await github.rest.issues.createLabel({
        ...context.repo,
        name: label,
        color: '1d76db',
      });
    } catch (error) {
      if (status(error) !== 422) throw error;
    }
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
