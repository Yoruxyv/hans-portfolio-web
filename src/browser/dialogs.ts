/** Owns backdrop dismissal and focus restoration for native modal dialogs. */
export function bindDialog(
  dialog: HTMLDialogElement,
  close: HTMLElement,
  signal: AbortSignal,
) {
  let opener: HTMLElement | undefined;
  let outside = false;
  const onBackdrop = (event: MouseEvent) => {
    const box = dialog.getBoundingClientRect();
    return (
      event.target === dialog &&
      (event.clientX < box.left ||
        event.clientX > box.right ||
        event.clientY < box.top ||
        event.clientY > box.bottom)
    );
  };
  close.addEventListener(
    'click',
    () => {
      dialog.close();
    },
    { signal },
  );
  dialog.addEventListener(
    'pointerdown',
    (event) => {
      outside = onBackdrop(event);
    },
    { signal },
  );
  dialog.addEventListener(
    'click',
    (event) => {
      if (outside && onBackdrop(event)) dialog.close();
      outside = false;
    },
    { signal },
  );
  dialog.addEventListener(
    'close',
    () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
      opener = undefined;
    },
    { signal },
  );

  return (button: HTMLElement) => {
    if (dialog.open) return;
    opener = button;
    dialog.showModal();
    dialog.scrollTop = 0;
    close.focus({ preventScroll: true });
  };
}

export function mountLightbox(signal: AbortSignal) {
  const dialog = document.querySelector('#project-lightbox');
  const close = document.querySelector('#lightbox-close');
  const output = document.querySelector('#lightbox-image');
  const title = document.querySelector('#lightbox-title');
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
        title.textContent = button.dataset.projectName ?? 'Project screenshot';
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
