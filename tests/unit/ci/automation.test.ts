// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { readFile } from 'node:fs/promises';
import { expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { z } from 'zod';
import {
  applyLabels,
  labelChanges,
  labelMetadata,
  reconcileLabels,
} from '../../../.github/labels';

it('takes ownership of its labels, recognizes renamed files, and preserves manual labels', () => {
  const changes = labelChanges(
    'fix(content): repair attribution',
    [{ filename: 'src/content/about.json', previous_filename: 'README.md' }],
    new Set(['bug', 'enhancement', 'manual', 'area:frontend']),
  );
  expect(changes).toEqual({
    add: ['area:content', 'area:documentation'],
    remove: ['enhancement', 'area:frontend'],
  });
  expect(labelChanges('fix: title', [], new Set(['bug', 'manual']))).toEqual({
    add: [],
    remove: [],
  });
});

it('keeps the imported ruleset check name aligned with the stable required job', async () => {
  const asset = async (file: string) =>
    readFile(new URL(`../../../.github/${file}`, import.meta.url), 'utf8');
  const ruleShape = z.object({
    rules: z.array(
      z.object({
        type: z.string(),
        parameters: z
          .object({
            required_status_checks: z
              .array(z.object({ context: z.string() }))
              .optional(),
          })
          .optional(),
      }),
    ),
  });
  const rules = ruleShape.parse(
    JSON.parse(await asset('rulesets/protect-main-quality-gates.json')),
  );
  const workflow = z
    .object({
      jobs: z.object({
        'quality-gate': z.object({ name: z.string(), if: z.string() }),
      }),
    })
    .parse(parse(await asset('workflows/quality.yml')));
  expect(
    rules.rules.find((rule) => rule.type === 'required_status_checks')?.parameters
      ?.required_status_checks,
  ).toEqual([{ context: workflow.jobs['quality-gate'].name }]);
  expect(workflow.jobs['quality-gate'].if).toContain('always()');
});

it('runs the full required workflow on draft changes and title or base edits', async () => {
  const trigger = z
    .object({
      on: z.object({
        pull_request: z.strictObject({ types: z.array(z.string()) }),
      }),
    })
    .parse(
      parse(
        await readFile(
          new URL('../../../.github/workflows/quality.yml', import.meta.url),
          'utf8',
        ),
      ),
    ).on.pull_request;

  expect(trigger.types).toEqual(['opened', 'synchronize', 'reopened', 'edited']);
});

const repository = { owner: 'owner', repo: 'portfolio' };

function labelerFixture(
  changedFiles: number,
  last: { filename: string; previous_filename?: string } = {
    filename: '.github/labels.ts',
  },
) {
  const listFiles = Object.assign(
    vi.fn(() =>
      Promise.resolve({
        data: [
          ...Array.from({ length: 100 }, (_, index) => ({ filename: `misc/${index}` })),
          last,
        ],
      }),
    ),
    { endpoint: vi.fn() },
  );
  const existing = ['bug', 'manual', 'area:frontend'];
  const listLabelsOnIssue = Object.assign(
    vi.fn(() => Promise.resolve({ data: existing.map((name) => ({ name })) })),
    { endpoint: vi.fn() },
  );
  const issues = {
    listLabelsOnIssue,
    listLabelsForRepo: Object.assign(
      vi.fn(() =>
        Promise.resolve({
          data: [
            { name: 'bug', color: '1d76db', description: null },
            { name: 'dependencies', color: '0366d6', description: 'Dependabot' },
            {
              name: 'enhancement',
              color: 'A2EEEF',
              description: labelMetadata.enhancement[1],
            },
          ],
        }),
      ),
      { endpoint: vi.fn() },
    ),
    createLabel: vi.fn(() => Promise.resolve()),
    updateLabel: vi.fn(() => Promise.resolve()),
    addLabels: vi.fn(() => Promise.resolve()),
    removeLabel: vi.fn(() => Promise.resolve()),
  };
  const routes: unknown[] = [];
  const github: Parameters<typeof applyLabels>[0]['github'] = {
    rest: { pulls: { listFiles }, issues },
    async paginate(operation, parameters) {
      // Octokit inspects endpoint metadata before invoking the method to walk its pages.
      expect(operation).toHaveProperty('endpoint');
      routes.push(operation);
      return (await operation(parameters)).data;
    },
  };
  const context = {
    repo: repository,
    issue: { number: 42 },
    payload: {
      pull_request: { number: 42, changed_files: changedFiles, title: 'fix: label' },
    },
  };
  return { github, context, listFiles, issues, routes };
}

it('rejects a repeated current path before any label reads or writes', async () => {
  const state = labelerFixture(101, { filename: 'misc/0', previous_filename: 'other' });
  await expect(applyLabels(state)).rejects.toThrow(/complete changed-file/);
  expect(state.routes).toEqual([state.listFiles]);
  for (const method of Object.values(state.issues))
    expect(method).not.toHaveBeenCalled();
});

it.each(['README.id.md', 'README.zh-CN.md'])(
  'labels %s on either side of a rename',
  async (filename) => {
    for (const last of [
      { filename, previous_filename: 'misc/0' },
      { filename: 'misc/new', previous_filename: filename },
    ]) {
      const state = labelerFixture(101, last);
      await applyLabels(state);
      expect(state.issues.addLabels).toHaveBeenCalledWith(
        expect.objectContaining({ labels: ['area:documentation'] }),
      );
    }
    expect(labelChanges('', [{ filename: 'README.backup.md' }], new Set()).add).toEqual(
      [],
    );
  },
);

it('passes both original Octokit endpoints and applies the complete paginated result', async () => {
  const state = labelerFixture(101);
  await applyLabels(state);

  expect(state.routes).toEqual([
    state.listFiles,
    state.issues.listLabelsOnIssue,
    state.issues.listLabelsForRepo,
  ]);
  expect(state.listFiles).toHaveBeenCalledWith({
    ...repository,
    pull_number: 42,
    per_page: 100,
  });
  expect(state.issues.listLabelsOnIssue).toHaveBeenCalledWith({
    ...repository,
    issue_number: 42,
    per_page: 100,
  });
  expect(state.issues.addLabels).toHaveBeenCalledExactlyOnceWith({
    ...repository,
    issue_number: 42,
    labels: ['area:ci'],
  });
  expect(state.issues.removeLabel).toHaveBeenCalledExactlyOnceWith({
    ...repository,
    issue_number: 42,
    name: 'area:frontend',
  });
});

it('updates existing managed labels in place and creates missing labels with their metadata', async () => {
  const { github, issues } = labelerFixture(0);
  await reconcileLabels({ github, repo: repository });
  expect(issues.updateLabel).toHaveBeenCalledExactlyOnceWith({
    ...repository,
    name: 'bug',
    color: 'd73a4a',
    description: labelMetadata.bug[1],
  });
  expect(issues.createLabel).toHaveBeenCalledTimes(
    Object.keys(labelMetadata).length - 2,
  );
  expect(issues.createLabel).toHaveBeenCalledWith({
    ...repository,
    name: 'area:frontend',
    color: 'e99695',
    description: labelMetadata['area:frontend'][1],
  });
  expect(issues.addLabels).not.toHaveBeenCalled();
  expect(issues.removeLabel).not.toHaveBeenCalled();
});

it('reconciles concurrent creations and surfaces unrelated label API errors', async () => {
  const { github, issues } = labelerFixture(0);
  const all = Object.entries(labelMetadata).map(([name, [color, description]]) => ({
    name,
    color,
    description,
  }));
  issues.listLabelsForRepo
    .mockResolvedValueOnce({ data: all.slice(1) })
    .mockResolvedValueOnce({ data: all });
  issues.createLabel.mockRejectedValueOnce({ status: 422 });
  await reconcileLabels({ github, repo: repository });
  expect(issues.updateLabel).not.toHaveBeenCalled();
  issues.createLabel.mockRejectedValueOnce({ status: 403 });
  await expect(reconcileLabels({ github, repo: repository })).rejects.toEqual({
    status: 403,
  });
});

it('leaves all existing labels alone when pagination returns an incomplete changed-file list', async () => {
  const state = labelerFixture(102);
  await expect(applyLabels(state)).rejects.toThrow('complete changed-file list');
  expect(state.issues.listLabelsOnIssue).not.toHaveBeenCalled();
  expect(state.issues.createLabel).not.toHaveBeenCalled();
  expect(state.issues.addLabels).not.toHaveBeenCalled();
  expect(state.issues.removeLabel).not.toHaveBeenCalled();
});
