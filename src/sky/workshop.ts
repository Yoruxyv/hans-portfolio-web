export function mountWorkshop(
  dialog: HTMLDialogElement,
  log: HTMLElement,
  signal: AbortSignal,
) {
  const form = dialog.querySelector('form');
  const controls = form?.querySelector('fieldset');
  const input = form?.querySelector('input');
  if (!form || !controls || !input) throw new Error('Incomplete workshop controls');

  const responses = new Map(
    Array.from(form.querySelectorAll<HTMLButtonElement>('[data-command]'), (button) => [
      button.dataset.command,
      button.dataset.response,
    ]),
  );
  form.addEventListener(
    'submit',
    (event) => {
      event.preventDefault();
      const suggestion =
        event.submitter instanceof HTMLButtonElement
          ? event.submitter.dataset.command
          : undefined;
      const command = (suggestion ?? input.value).trim().slice(0, 64);
      if (!command) return;
      input.value = '';
      const key = command.toLowerCase().replace(/\s+/g, ' ');
      if (key === 'clear') {
        log.replaceChildren();
        return;
      }

      const line = document.createElement('div');
      line.textContent = `$ ${command}\n${responses.get(key) ?? log.dataset.unknown ?? ''}`;
      log.append(line);
      if (log.childElementCount > 12) log.firstElementChild?.remove();
      log.scrollTop = log.scrollHeight;
    },
    { signal },
  );
  log.textContent = log.dataset.ready ?? '';
  controls.disabled = false;
}
