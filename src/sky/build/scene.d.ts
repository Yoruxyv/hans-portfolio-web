// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// Plain TypeScript tools do not load Astro's component language service.
declare module '@/sky/nursery/NurseryScene.astro' {
  import type { experimental_AstroContainer as AstroContainer } from 'astro/container';

  const scene: Parameters<AstroContainer['renderToString']>[0];
  export default scene;
}

declare module '@/sky/visitor/VisitorScene.astro' {
  import type { experimental_AstroContainer as AstroContainer } from 'astro/container';

  const scene: Parameters<AstroContainer['renderToString']>[0];
  export default scene;
}

declare module '@/sky/moonkeeper/MoonkeeperScene.astro' {
  import type { experimental_AstroContainer as AstroContainer } from 'astro/container';

  const scene: Parameters<AstroContainer['renderToString']>[0];
  export default scene;
}

declare module '@/sky/wind/WindScene.astro' {
  import type { experimental_AstroContainer as AstroContainer } from 'astro/container';

  const scene: Parameters<AstroContainer['renderToString']>[0];
  export default scene;
}

declare module '@/sky/atlas/AtlasScene.astro' {
  import type { experimental_AstroContainer as AstroContainer } from 'astro/container';
  const scene: Parameters<AstroContainer['renderToString']>[0];
  export default scene;
}

declare module '@/sky/train/TrainScene.astro' {
  import type { experimental_AstroContainer as AstroContainer } from 'astro/container';

  const scene: Parameters<AstroContainer['renderToString']>[0];
  export default scene;
}
