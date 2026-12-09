const activityTypes = new Map([
  ['feat', 'Feature'],
  ['fix', 'Fix'],
  ['docs', 'Documentation'],
  ['refactor', 'Refactor'],
  ['perf', 'Performance'],
  ['style', 'Style'],
  ['test', 'Tests'],
  ['build', 'Build'],
  ['ci', 'CI'],
  ['chore', 'Maintenance'],
  ['revert', 'Revert'],
]);

const checkedAt = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});

export function formatActivityTitle(rawTitle: string) {
  const match =
    /^(?<prefix>[a-z]+)(?:\((?<scope>[^()\r\n]+)\))?(?<breaking>!)?: (?<title>\S.*)$/.exec(
      rawTitle,
    );
  const type = activityTypes.get(match?.groups?.prefix ?? '');
  if (!type || !match?.groups?.title) return { type: 'Merged PR', title: rawTitle };

  const { title, scope, breaking } = match.groups;
  return {
    type,
    title,
    scope,
    breaking: Boolean(breaking),
  };
}

export function formatSyncTime(instant: string) {
  return `${checkedAt.format(new Date(instant))} UTC`;
}
