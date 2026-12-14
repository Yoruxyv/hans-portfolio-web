import { byId } from '@/shared/by-id';
import { listeners } from '@/shared/listen';
import { bindDialog } from '@/browser/dialogs';

export function mountEvidence(signal: AbortSignal) {
  const dialog = byId('work-dialog');
  const close = byId('work-close');
  const title = byId('work-title');
  const kicker = byId('work-kicker');
  const content = byId('work-content');
  if (!(dialog instanceof HTMLDialogElement) || !close || !title || !kicker || !content)
    return;

  const open = bindDialog(dialog, close, signal);
  const on = listeners(signal);
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    '[data-open-project], [data-open-story]',
  )) {
    const { openProject, openStory } = button.dataset;
    const template = byId(
      `evidence-${openProject ? 'project-' + openProject : 'story-' + (openStory ?? '')}`,
    );
    if (!(template instanceof HTMLTemplateElement)) continue;
    on(button, 'click', () => {
      title.textContent = template.dataset.title ?? '';
      kicker.textContent = template.dataset.kicker ?? '';
      content.replaceChildren(template.content.cloneNode(true));
      open(button);
      // The authored overview and close button work during the import.
      const first = content.firstElementChild;
      const controls = content.querySelectorAll('button');
      for (const control of controls) control.disabled = true;
      import('./viewer.browser')
        .then((viewer) => {
          if (first === content.firstElementChild) viewer.show(content, signal, button);
        })
        .catch(() => {
          if (first !== content.firstElementChild) return;
          // An offline viewer still exposes all evidence and source links.
          for (const control of controls) control.remove();
          for (const panel of content.querySelectorAll<HTMLElement>('[hidden]'))
            panel.hidden = false;
        });
    });
  }
  on(dialog, 'close', () => {
    if (!dialog.open) content.replaceChildren();
  });
}
