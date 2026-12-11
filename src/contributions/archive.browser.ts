function fill(template: string | undefined, values: Record<string, string>) {
  return (
    template?.replace(/\{(\w+)\}/g, (token, key: string) => values[key] ?? token) ?? ''
  );
}

export function mountArchive(signal: AbortSignal) {
  const root = document.querySelector<HTMLElement>('#contributions');
  const status = document.querySelector('#results-status');
  const end = document.querySelector('#archive-end');
  const empty = document.querySelector('#empty-results');
  const reset = document.querySelector('#reset-filter');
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
