import { bindDialog } from '@/browser/dialogs';

export function mountLightbox(signal: AbortSignal) {
  const dialog = document.querySelector('#project-lightbox');
  const close = document.querySelector('#lightbox-close');
  const output = document.querySelector('#lightbox-image');
  const title = document.querySelector<HTMLElement>('#lightbox-title');
  const caption = document.querySelector('#lightbox-caption');
  if (
    !(dialog instanceof HTMLDialogElement) ||
    !(close instanceof HTMLElement) ||
    !(output instanceof HTMLImageElement) ||
    !title ||
    !caption
  )
    return;

  const open = bindDialog(dialog, close, signal);
  for (const button of document.querySelectorAll<HTMLElement>('[data-inspect]')) {
    button.addEventListener(
      'click',
      () => {
        const source = button.querySelector('img');
        if (!source) return;
        output.src = source.currentSrc || source.src;
        output.alt = source.alt;
        title.textContent =
          button.dataset.projectName ?? title.dataset.screenshotTitle ?? '';
        caption.textContent = source.alt;
        const ratio =
          source.width && source.height
            ? Number(source.getAttribute('width')) /
              Number(source.getAttribute('height'))
            : 1.5;
        dialog.style.setProperty(
          '--lightbox-ratio',
          String(Number.isFinite(ratio) && ratio > 0 ? ratio : 1.5),
        );
        open(button);
      },
      { signal },
    );
  }
  dialog.addEventListener(
    'close',
    () => {
      output.removeAttribute('src');
    },
    { signal },
  );
}
