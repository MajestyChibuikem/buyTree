// A shop's brand colour drives the `cinematic-dark` accent on its storefront
// (see tailwind.config.js, which reads it from the --brand-dark variable).
export function brandStyle(shop) {
  const hex = /^#?([0-9a-f]{6})$/i.exec(shop?.brand_color || '')?.[1];
  if (!hex) return undefined;
  const rgb = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(' ');
  return { '--brand-dark': rgb };
}
