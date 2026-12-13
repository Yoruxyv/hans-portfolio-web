// Plain TypeScript tools do not load Astro's component language service.
declare module '@/sky/NurseryScene.astro' {
  import type { experimental_AstroContainer as AstroContainer } from 'astro/container';

  const scene: Parameters<AstroContainer['renderToString']>[0];
  export default scene;
}

declare module '@/sky/VisitorScene.astro' {
  import type { experimental_AstroContainer as AstroContainer } from 'astro/container';

  const scene: Parameters<AstroContainer['renderToString']>[0];
  export default scene;
}

declare module '@/sky/MoonkeeperScene.astro' {
  import type { experimental_AstroContainer as AstroContainer } from 'astro/container';

  const scene: Parameters<AstroContainer['renderToString']>[0];
  export default scene;
}

declare module '@/sky/WindScene.astro' {
  import type { experimental_AstroContainer as AstroContainer } from 'astro/container';

  const scene: Parameters<AstroContainer['renderToString']>[0];
  export default scene;
}

declare module '@/sky/AtlasScene.astro' {
  import type { experimental_AstroContainer as AstroContainer } from 'astro/container';
  const scene: Parameters<AstroContainer['renderToString']>[0];
  export default scene;
}

declare module '@/sky/TrainScene.astro' {
  import type { experimental_AstroContainer as AstroContainer } from 'astro/container';

  const scene: Parameters<AstroContainer['renderToString']>[0];
  export default scene;
}
