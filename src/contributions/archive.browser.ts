// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { byId } from '@/shared/by-id';
function fill(template: string | undefined, values: Record<string, string>) {
  return (
    template?.replace(/\{(\w+)\}/g, (token, key: string) => values[key] ?? token) ?? ''
  );
}

/** Filter rendered contributions in place. Register once per document lifetime. */
export function mountArchive(signal: AbortSignal) {
  const root = byId('contributions');
  const status = byId('results-status');
  const end = byId('archive-end');
  const empty = byId('empty-results');
  const reset = byId('reset-filter');
  if (
    !root ||
    !status ||
    !end ||
    !(reset instanceof HTMLButtonElement) ||
    !(empty instanceof HTMLElement)
  )
    return;

  const buttons = [
    ...root.querySelectorAll<HTMLButtonElement>('button[data-category]'),
  ];
  const rows = [...root.querySelectorAll<HTMLElement>('.pr-row')];
  const groups = [...root.querySelectorAll<HTMLElement>('.repo-group')];

  const labels = root.dataset;
  const formatter = new Intl.NumberFormat(document.documentElement.lang);
  const count = (value: number) => formatter.format(value);
  const filter = (category: string) => {
    let matches = 0;
    for (const row of rows) {
      row.hidden =
        category !== 'all' && !row.dataset.categories?.split(' ').includes(category);
      if (!row.hidden) matches++;
    }
    let matchingGroups = 0;
    for (const group of groups) {
      group.hidden = !group.querySelector('.pr-row:not([hidden])');
      if (!group.hidden) matchingGroups++;
    }
    for (const button of buttons)
      button.setAttribute('aria-pressed', String(button.dataset.category === category));
    const filtered = category !== 'all';
    const filteredMessage =
      matchingGroups === 1 ? labels.showFilteredOne : labels.showFilteredMany;
    status.textContent = fill(filtered ? filteredMessage : labels.showAll, {
      matches: count(matches),
      total: count(rows.length),
      repositories: count(filtered ? matchingGroups : groups.length),
    });
    reset.hidden = !filtered;
    empty.hidden = matches !== 0;
    const ending = matches === 1 ? labels.endOne : labels.endMany;
    end.textContent = fill(filtered ? ending : labels.endAll, {
      count: count(matches),
      total: count(rows.length),
    });
  };

  for (const button of buttons)
    button.addEventListener(
      'click',
      () => {
        filter(button.dataset.category ?? 'all');
      },
      { signal },
    );
  reset.addEventListener(
    'click',
    () => {
      filter('all');
      buttons[0]?.focus();
    },
    { signal },
  );
}
