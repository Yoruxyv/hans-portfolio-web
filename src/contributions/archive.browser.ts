export function mountArchive(signal: AbortSignal) {
  const root = document.querySelector('#contributions');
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
    status.textContent = filtered
      ? `${matches} of ${rows.length} merged PRs in ${matchingGroups} ${matchingGroups === 1 ? 'repository' : 'repositories'}`
      : `Showing all ${rows.length} merged PRs in ${groups.length} repositories`;
    reset.hidden = !filtered;
    empty.hidden = matches !== 0;
    end.textContent = filtered
      ? `${matches} matching ${matches === 1 ? 'PR is' : 'PRs are'} shown above.`
      : `All ${rows.length} qualifying PRs are shown above.`;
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
