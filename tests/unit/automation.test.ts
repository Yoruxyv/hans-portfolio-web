import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { parse } from 'yaml';
import { z } from 'zod';
import { labelChanges } from '../../.github/labels';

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
    readFile(new URL(`../../.github/${file}`, import.meta.url), 'utf8');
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
