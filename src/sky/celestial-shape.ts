export function selectShape(node: SVGSVGElement, kind: string, variation: number) {
  const name = `#creation-${kind}`;
  node.querySelector('.disc use')?.setAttribute('href', name);
  node.querySelector('.core')?.setAttribute('href', name + '-core');
  node.style.setProperty('--tint', `${variation * 22 - 11}deg`);
}

export function pose(x: number, y: number, angle: number, scale: number) {
  return `left:${x - 108}px;top:${y - 108}px;--angle:${angle}rad;--flight-size:${scale}`;
}
