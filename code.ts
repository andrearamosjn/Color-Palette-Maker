figma.showUI(__html__, { width: 360, height: 640, themeColors: true });

// --- Types ---

interface ColorEntry {
  hex: string;
  name: string;
}

interface GenerateMessage {
  type: 'generate';
  colors: ColorEntry[];
  variantCount: number;
  displayMode: string;
  formats: string[];
  tokenType: string;
  dsName: string;
  nameFormat: string;
  modeLight: boolean;
  modeDark: boolean;
  codeSyntax: string;
  autoDesc: boolean;
  descText: string;
  addToStyles: boolean;
  addToVariables: boolean;
}

interface RampShade {
  step: number;
  r: number;
  g: number;
  b: number;
  hex: string;
  hslH: number;
  hslS: number;
  hslL: number;
  rgb255: { r: number; g: number; b: number };
  oklchL: number;
  oklchC: number;
  oklchH: number;
  isBase?: boolean;
}

// --- Color utilities ---

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  hex = hex.replace('#', '');
  if (hex.length === 3) {
    hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  }
  const num = parseInt(hex, 16);
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (c: number): string =>
    Math.round(Math.min(1, Math.max(0, c)) * 255)
      .toString(16)
      .padStart(2, '0');
  return toHex(r) + toHex(g) + toHex(b);
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      case b: h = ((r - g) / d + 4) / 6; break;
    }
  }

  return { h, s, l };
}

function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  if (s === 0) return { r: l, g: l, b: l };

  const hue2rgb = (p: number, q: number, t: number): number => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: hue2rgb(p, q, h + 1 / 3),
    g: hue2rgb(p, q, h),
    b: hue2rgb(p, q, h - 1 / 3),
  };
}

// --- OKLCH conversion ---

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function rgbToOklch(r: number, g: number, b: number): { L: number; C: number; H: number } {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);

  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2024326023 * lg + 0.6892649158 * lb;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  const okL = 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_;
  const okA = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_;
  const okB = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_;

  const C = Math.sqrt(okA * okA + okB * okB);
  let H = Math.atan2(okB, okA) * 180 / Math.PI;
  if (H < 0) H += 360;

  return { L: okL, C, H };
}

// --- Contrast utilities ---

function wcagContrastRatio(bgR: number, bgG: number, bgB: number, fgR: number, fgG: number, fgB: number): number {
  const Lbg = 0.2126 * srgbToLinear(bgR) + 0.7152 * srgbToLinear(bgG) + 0.0722 * srgbToLinear(bgB);
  const Lfg = 0.2126 * srgbToLinear(fgR) + 0.7152 * srgbToLinear(fgG) + 0.0722 * srgbToLinear(fgB);
  const lighter = Math.max(Lbg, Lfg);
  const darker = Math.min(Lbg, Lfg);
  return (lighter + 0.05) / (darker + 0.05);
}

function wcagLevel(ratio: number): string {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA 18+';
  return 'Fail';
}

function calcAPCA(bgR: number, bgG: number, bgB: number, fgR: number, fgG: number, fgB: number): number {
  const toY = (cr: number, cg: number, cb: number): number =>
    0.2126729 * Math.pow(cr, 2.4) + 0.7151522 * Math.pow(cg, 2.4) + 0.0721750 * Math.pow(cb, 2.4);

  let Ybg = toY(bgR, bgG, bgB);
  let Ytxt = toY(fgR, fgG, fgB);

  if (Ybg < 0.022) Ybg += Math.pow(0.022 - Ybg, 1.414);
  if (Ytxt < 0.022) Ytxt += Math.pow(0.022 - Ytxt, 1.414);

  const bgC = Math.pow(Ybg, 0.56);
  const txtC = Math.pow(Ytxt, 0.57);

  const SAPC = (bgC - txtC) * 1.14;

  if (SAPC > 0.1) return Math.round((SAPC - 0.027) * 100);
  if (SAPC < -0.1) return Math.round(Math.abs((SAPC + 0.027) * 100));
  return 0;
}

// --- Ramp generation ---
// 100 = lightest, N*100 = darkest
// The exact input color is preserved at the step closest to its natural lightness.
// Lighter steps interpolate from 95% to the base, darker from the base to 5%.

function buildShade(step: number, r: number, g: number, b: number, originalHex?: string): RampShade {
  const hsl = rgbToHsl(r, g, b);
  const oklch = rgbToOklch(r, g, b);
  return {
    step,
    r, g, b,
    hex: originalHex || rgbToHex(r, g, b),
    hslH: Math.round(hsl.h * 360),
    hslS: Math.round(hsl.s * 100),
    hslL: Math.round(hsl.l * 100),
    rgb255: {
      r: Math.round(r * 255),
      g: Math.round(g * 255),
      b: Math.round(b * 255),
    },
    oklchL: Math.round(oklch.L * 100),
    oklchC: Math.round(oklch.C * 1000) / 1000,
    oklchH: Math.round(oklch.H),
  };
}

function generateRamp(hex: string, variantCount: number): RampShade[] {
  const rgb = hexToRgb(hex);
  const baseHsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  const baseLightness = baseHsl.l;

  // Find which step index best matches the base color's lightness.
  // Range: index 0 → L 0.95 (lightest), index N-1 → L 0.05 (darkest)
  const rawIndex = (0.95 - baseLightness) / 0.90 * (variantCount - 1);
  const baseIndex = Math.max(0, Math.min(variantCount - 1, Math.round(rawIndex)));

  const ramp: RampShade[] = [];

  for (let i = 0; i < variantCount; i++) {
    const step = (i + 1) * 100;

    if (i === baseIndex) {
      // Exact input color — no modification
      const baseShade = buildShade(step, rgb.r, rgb.g, rgb.b, hex);
      baseShade.isBase = true;
      ramp.push(baseShade);
      continue;
    }

    let l: number;

    if (i < baseIndex) {
      // Lighter steps: interpolate from 0.95 down to baseLightness
      const t = i / baseIndex;
      l = 0.95 - t * (0.95 - baseLightness);
    } else {
      // Darker steps: interpolate from baseLightness down to 0.05
      const stepsAfter = variantCount - 1 - baseIndex;
      const t = (i - baseIndex) / stepsAfter;
      l = baseLightness - t * (baseLightness - 0.05);
    }

    const newRgb = hslToRgb(baseHsl.h, baseHsl.s, l);
    ramp.push(buildShade(step, newRgb.r, newRgb.g, newRgb.b));
  }

  return ramp;
}

function generateDarkRamp(hex: string, variantCount: number): RampShade[] {
  const rgb = hexToRgb(hex);
  const baseHsl = rgbToHsl(rgb.r, rgb.g, rgb.b);

  // Dark mode: step 100 = very dark (L≈8%), step 900 = very light (L≈90%)
  // Saturation boosted ~12% for vibrancy on dark backgrounds (capped at 1)
  const darkSat = Math.min(1, baseHsl.s * 1.12);

  const ramp: RampShade[] = [];
  for (let i = 0; i < variantCount; i++) {
    const step = (i + 1) * 100;
    const t = variantCount > 1 ? i / (variantCount - 1) : 0;
    // Non-linear curve: compressed in the darks, expanded in the lights
    // This gives more dark shades for surfaces and fewer ultra-light ones
    const l = 0.08 + Math.pow(t, 0.85) * 0.82;
    const newRgb = hslToRgb(baseHsl.h, darkSat, l);
    ramp.push(buildShade(step, newRgb.r, newRgb.g, newRgb.b));
  }
  return ramp;
}

// --- Build info lines for a shade ---

function buildInfoLines(shade: RampShade, formats: string[]): string[] {
  const lines: string[] = [];
  for (const fmt of formats) {
    switch (fmt) {
      case 'hex':
        lines.push(`HEX: #${shade.hex.toUpperCase()}`);
        break;
      case 'rgb':
        lines.push(`RGB: ${shade.rgb255.r}, ${shade.rgb255.g}, ${shade.rgb255.b}`);
        break;
      case 'hsl':
        lines.push(`HSL: ${shade.hslH}, ${shade.hslS}%, ${shade.hslL}%`);
        break;
      case 'oklch':
        lines.push(`OKLCH: ${shade.oklchL}%, ${shade.oklchC}, ${shade.oklchH}`);
        break;
    }
  }
  return lines;
}

// --- Positioning helper ---

function getNextX(page: PageNode): number {
  let maxX = 0;
  for (const child of page.children) {
    const right = child.x + child.width;
    if (right > maxX) maxX = right;
  }
  return page.children.length > 0 ? maxX + 100 : 0;
}

// --- MODE: Card Horizontal (current) ---

function buildCardHorizontalComponent(
  formats: string[],
  compPage: PageNode
): ComponentNode {
  const shade: RampShade = { step: 100, r: 0.8, g: 0.8, b: 0.8, hex: 'CCCCCC', hslH: 0, hslS: 0, hslL: 80, rgb255: { r: 204, g: 204, b: 204 }, oklchL: 83, oklchC: 0, oklchH: 0 };
  const lines = buildInfoLines(shade, formats);

  const comp = figma.createComponent();
  comp.name = 'Color';
  comp.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }];
  comp.cornerRadius = 14;
  comp.clipsContent = true;
  comp.layoutMode = 'VERTICAL';
  comp.primaryAxisSizingMode = 'AUTO';
  comp.counterAxisSizingMode = 'FIXED';
  comp.resize(360, 100);
  comp.paddingTop = 20;
  comp.paddingBottom = 20;
  comp.paddingLeft = 24;
  comp.paddingRight = 24;
  comp.itemSpacing = 0;

  const compRow = figma.createFrame();
  compRow.name = 'Row';
  compRow.layoutMode = 'HORIZONTAL';
  compRow.primaryAxisSizingMode = 'FIXED';
  compRow.counterAxisSizingMode = 'AUTO';
  compRow.itemSpacing = 14;
  compRow.counterAxisAlignItems = 'CENTER';
  compRow.fills = [];
  comp.appendChild(compRow);
  compRow.layoutSizingHorizontal = 'FILL';

  const compSwatch = figma.createFrame();
  compSwatch.name = 'Swatch';
  compSwatch.resize(120, 120);
  compSwatch.cornerRadius = 6;
  compSwatch.fills = [{ type: 'SOLID', color: { r: shade.r, g: shade.g, b: shade.b } }];
  compSwatch.layoutMode = 'VERTICAL';
  compSwatch.primaryAxisSizingMode = 'FIXED';
  compSwatch.counterAxisSizingMode = 'FIXED';
  compSwatch.primaryAxisAlignItems = 'MAX';
  compSwatch.paddingBottom = 10;
  compSwatch.paddingLeft = 10;
  compSwatch.paddingRight = 10;
  compSwatch.itemSpacing = 0;
  compSwatch.clipsContent = true;
  compRow.appendChild(compSwatch);

  const hContrastColor = { r: 1, g: 1, b: 1 };

  const hWcagRow = figma.createFrame();
  hWcagRow.name = 'WCAGRow';
  hWcagRow.layoutMode = 'HORIZONTAL';
  hWcagRow.primaryAxisSizingMode = 'FIXED';
  hWcagRow.counterAxisSizingMode = 'AUTO';
  hWcagRow.primaryAxisAlignItems = 'SPACE_BETWEEN';
  hWcagRow.fills = [];
  hWcagRow.itemSpacing = 4;
  compSwatch.appendChild(hWcagRow);
  hWcagRow.layoutSizingHorizontal = 'FILL';

  const hWcagLabel = figma.createText();
  hWcagLabel.name = 'WCAGLabel';
  hWcagLabel.characters = 'WCAG 2';
  hWcagLabel.fontSize = 8;
  hWcagLabel.fontName = { family: 'Inter', style: 'Regular' };
  hWcagLabel.fills = [{ type: 'SOLID', color: hContrastColor }];
  hWcagRow.appendChild(hWcagLabel);

  const hWcagValue = figma.createText();
  hWcagValue.name = 'WCAGValue';
  hWcagValue.characters = '1.61 :1  Fail';
  hWcagValue.fontSize = 8;
  hWcagValue.fontName = { family: 'Inter', style: 'Semi Bold' };
  hWcagValue.fills = [{ type: 'SOLID', color: hContrastColor }];
  hWcagRow.appendChild(hWcagValue);

  const hApcaRow = figma.createFrame();
  hApcaRow.name = 'APCARow';
  hApcaRow.layoutMode = 'HORIZONTAL';
  hApcaRow.primaryAxisSizingMode = 'FIXED';
  hApcaRow.counterAxisSizingMode = 'AUTO';
  hApcaRow.primaryAxisAlignItems = 'SPACE_BETWEEN';
  hApcaRow.fills = [];
  hApcaRow.itemSpacing = 4;
  compSwatch.appendChild(hApcaRow);
  hApcaRow.layoutSizingHorizontal = 'FILL';

  const hApcaLabel = figma.createText();
  hApcaLabel.name = 'APCALabel';
  hApcaLabel.characters = 'APCA';
  hApcaLabel.fontSize = 8;
  hApcaLabel.fontName = { family: 'Inter', style: 'Regular' };
  hApcaLabel.fills = [{ type: 'SOLID', color: hContrastColor }];
  hApcaRow.appendChild(hApcaLabel);

  const hApcaValue = figma.createText();
  hApcaValue.name = 'APCAValue';
  hApcaValue.characters = '25';
  hApcaValue.fontSize = 8;
  hApcaValue.fontName = { family: 'Inter', style: 'Semi Bold' };
  hApcaValue.fills = [{ type: 'SOLID', color: hContrastColor }];
  hApcaRow.appendChild(hApcaValue);

  const compInfo = figma.createFrame();
  compInfo.name = 'Info';
  compInfo.layoutMode = 'VERTICAL';
  compInfo.primaryAxisSizingMode = 'AUTO';
  compInfo.counterAxisSizingMode = 'FIXED';
  compInfo.itemSpacing = 6;
  compInfo.fills = [];
  compRow.appendChild(compInfo);
  compInfo.layoutSizingHorizontal = 'FILL';

  const compName = figma.createText();
  compName.name = 'Name';
  compName.characters = 'Color 100';
  compName.fontSize = 14;
  compName.fontName = { family: 'Inter', style: 'Bold' };
  compName.fills = [{ type: 'SOLID', color: { r: 0.1, g: 0.1, b: 0.1 } }];
  compName.textAutoResize = 'HEIGHT';
  compInfo.appendChild(compName);
  compName.layoutSizingHorizontal = 'FILL';

  for (const line of lines) {
    const t = figma.createText();
    t.name = 'Value';
    t.characters = line;
    t.fontSize = 11;
    t.fontName = { family: 'Inter', style: 'Regular' };
    t.fills = [{ type: 'SOLID', color: { r: 0.5, g: 0.5, b: 0.5 } }];
    t.textAutoResize = 'HEIGHT';
    compInfo.appendChild(t);
    t.layoutSizingHorizontal = 'FILL';
  }

  // Token badge
  const tokenBadge = figma.createFrame();
  tokenBadge.name = 'Token';
  tokenBadge.layoutMode = 'HORIZONTAL';
  tokenBadge.primaryAxisSizingMode = 'AUTO';
  tokenBadge.counterAxisSizingMode = 'AUTO';
  tokenBadge.paddingTop = 4;
  tokenBadge.paddingBottom = 4;
  tokenBadge.paddingLeft = 10;
  tokenBadge.paddingRight = 10;
  tokenBadge.cornerRadius = 6;
  tokenBadge.fills = [{ type: 'SOLID', color: { r: 0.94, g: 0.94, b: 0.94 } }];
  const tokenText = figma.createText();
  tokenText.name = 'TokenName';
  tokenText.characters = 'color-100';
  tokenText.fontSize = 11;
  tokenText.fontName = { family: 'Inter', style: 'Regular' };
  tokenText.fills = [{ type: 'SOLID', color: { r: 0.3, g: 0.3, b: 0.3 } }];
  tokenBadge.appendChild(tokenText);
  compInfo.appendChild(tokenBadge);

  comp.x = getNextX(compPage);
  comp.y = 0;
  compPage.appendChild(comp);
  return comp;
}

async function createCardHorizontal(
  colorName: string,
  ramp: RampShade[],
  formats: string[],
  parent: FrameNode,
  comp: ComponentNode,
  nameFormat: string,
  isDark = false,
  sectionTitle?: string
): Promise<void> {
  // ── Title ──
  const titleWrap = figma.createFrame();
  titleWrap.name = 'Title';
  titleWrap.layoutMode = 'VERTICAL';
  titleWrap.primaryAxisSizingMode = 'AUTO';
  titleWrap.paddingTop = 4;
  titleWrap.paddingBottom = 8;
  titleWrap.fills = [];
  const titleText = figma.createText();
  titleText.characters = sectionTitle !== undefined ? sectionTitle : colorName;
  titleText.fontSize = 18;
  titleText.fontName = { family: 'Inter', style: 'Bold' };
  titleText.fills = [{ type: 'SOLID', color: isDark ? { r: 0.95, g: 0.95, b: 0.95 } : { r: 0.1, g: 0.1, b: 0.1 } }];
  titleWrap.appendChild(titleText);
  parent.appendChild(titleWrap);
  titleWrap.layoutSizingHorizontal = 'FILL';

  const darkNameFill = [{ type: 'SOLID' as const, color: { r: 0.95, g: 0.95, b: 0.95 } }];
  const darkValFill = [{ type: 'SOLID' as const, color: { r: 0.6, g: 0.6, b: 0.6 } }];

  // ── Instances for each shade ──
  for (let i = 0; i < ramp.length; i++) {
    const shade = ramp[i];
    const lines = buildInfoLines(shade, formats);

    const inst = comp.createInstance();
    inst.name = `${colorName} ${shade.step}`;

    // Remove instance bg/radius/padding — card provides these
    inst.fills = [];
    inst.cornerRadius = 0;
    inst.paddingTop = 10;
    inst.paddingBottom = 10;
    inst.paddingLeft = 0;
    inst.paddingRight = 0;

    parent.appendChild(inst);
    inst.layoutSizingHorizontal = 'FILL';

    // Override swatch
    const instRow = inst.children[0] as FrameNode;
    const sw = instRow.children[0] as FrameNode;
    sw.fills = [{ type: 'SOLID', color: { r: shade.r, g: shade.g, b: shade.b } }];

    // Override contrast inside swatch
    const lum = 0.2126 * shade.r + 0.7152 * shade.g + 0.0722 * shade.b;
    const fgR = lum > 0.45 ? 0 : 1;
    const fgG = lum > 0.45 ? 0 : 1;
    const fgB = lum > 0.45 ? 0 : 1;
    const ratio = wcagContrastRatio(shade.r, shade.g, shade.b, fgR, fgG, fgB);
    const level = wcagLevel(ratio);
    const apca = calcAPCA(shade.r, shade.g, shade.b, fgR, fgG, fgB);
    const cFills = [{ type: 'SOLID' as const, color: { r: fgR, g: fgG, b: fgB } }];
    const wcagRow = sw.children[0] as FrameNode;
    const apcaRow = sw.children[1] as FrameNode;
    (wcagRow.children[0] as TextNode).fills = cFills;
    (wcagRow.children[1] as TextNode).fills = cFills;
    (wcagRow.children[1] as TextNode).characters = `${ratio.toFixed(2)} :1  ${level}`;
    (apcaRow.children[0] as TextNode).fills = cFills;
    (apcaRow.children[1] as TextNode).fills = cFills;
    (apcaRow.children[1] as TextNode).characters = `${apca} ${apca >= 60 ? '\u2713' : '\u2717'}`;

    // Override texts
    const info = instRow.children[1] as FrameNode;
    const nameNode = info.children[0] as TextNode;
    nameNode.characters = `${colorName} ${shade.step}`;
    if (isDark) nameNode.fills = darkNameFill;
    for (let j = 0; j < lines.length; j++) {
      const valNode = info.children[j + 1] as TextNode;
      valNode.characters = lines[j];
      if (isDark) valNode.fills = darkValFill;
    }

    // Override token name
    const tokenBadge = info.children[info.children.length - 1] as FrameNode;
    (tokenBadge.children[0] as TextNode).characters = formatTokenName(colorName, shade.step, nameFormat);
    if (isDark) {
      tokenBadge.fills = [{ type: 'SOLID', color: { r: 0.2, g: 0.2, b: 0.2 } }];
      (tokenBadge.children[0] as TextNode).fills = [{ type: 'SOLID', color: { r: 0.7, g: 0.7, b: 0.7 } }];
    }

    // Divider
    if (i < ramp.length - 1) {
      const divider = figma.createRectangle();
      divider.name = 'divider';
      divider.resize(100, 1);
      divider.fills = [{ type: 'SOLID', color: isDark ? { r: 0.25, g: 0.25, b: 0.25 } : { r: 0.93, g: 0.93, b: 0.93 } }];
      parent.appendChild(divider);
      divider.layoutSizingHorizontal = 'FILL';
    }
  }
}

// --- MODE: Card Vertical ---

function buildCardVerticalComponent(
  formats: string[],
  compPage: PageNode
): ComponentNode {
  const CARD_W = 200;
  const SWATCH_H = 160;
  const shade: RampShade = { step: 100, r: 0.8, g: 0.8, b: 0.8, hex: 'CCCCCC', hslH: 0, hslS: 0, hslL: 80, rgb255: { r: 204, g: 204, b: 204 }, oklchL: 83, oklchC: 0, oklchH: 0 };
  const lines = buildInfoLines(shade, formats);

  const comp = figma.createComponent();
  comp.name = 'Color';
  comp.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }];
  comp.strokes = [{ type: 'SOLID', color: { r: 0.88, g: 0.88, b: 0.88 } }];
  comp.strokeWeight = 1;
  comp.cornerRadius = 14;
  comp.clipsContent = true;
  comp.layoutMode = 'VERTICAL';
  comp.counterAxisSizingMode = 'FIXED';
  comp.resize(CARD_W, 100);
  comp.primaryAxisSizingMode = 'AUTO';
  comp.itemSpacing = 0;

  const compSwatch = figma.createFrame();
  compSwatch.name = 'Swatch';
  compSwatch.resize(CARD_W, SWATCH_H);
  compSwatch.fills = [{ type: 'SOLID', color: { r: shade.r, g: shade.g, b: shade.b } }];
  compSwatch.layoutMode = 'VERTICAL';
  compSwatch.primaryAxisSizingMode = 'FIXED';
  compSwatch.paddingTop = 10;
  compSwatch.paddingLeft = 12;
  compSwatch.paddingRight = 12;
  compSwatch.paddingBottom = 10;
  compSwatch.itemSpacing = 0;
  comp.appendChild(compSwatch);
  compSwatch.layoutSizingHorizontal = 'FILL';

  // Contrast overlay
  const contrastBox = figma.createFrame();
  contrastBox.name = 'Contrast';
  contrastBox.layoutMode = 'VERTICAL';
  contrastBox.primaryAxisSizingMode = 'AUTO';
  contrastBox.counterAxisSizingMode = 'AUTO';
  contrastBox.paddingTop = 8;
  contrastBox.paddingBottom = 8;
  contrastBox.paddingLeft = 10;
  contrastBox.paddingRight = 10;
  contrastBox.itemSpacing = 2;
  contrastBox.cornerRadius = 8;
  contrastBox.fills = [];
  compSwatch.appendChild(contrastBox);
  contrastBox.layoutSizingHorizontal = 'FILL';

  const contrastTextColor = { r: 0.3, g: 0.3, b: 0.3 };

  // WCAG row
  const wcagRow = figma.createFrame();
  wcagRow.name = 'WCAGRow';
  wcagRow.layoutMode = 'HORIZONTAL';
  wcagRow.primaryAxisSizingMode = 'FIXED';
  wcagRow.counterAxisSizingMode = 'AUTO';
  wcagRow.primaryAxisAlignItems = 'SPACE_BETWEEN';
  wcagRow.fills = [];
  wcagRow.itemSpacing = 8;
  contrastBox.appendChild(wcagRow);
  wcagRow.layoutSizingHorizontal = 'FILL';

  const wcagLabel = figma.createText();
  wcagLabel.name = 'WCAGLabel';
  wcagLabel.characters = 'WCAG 2';
  wcagLabel.fontSize = 10;
  wcagLabel.fontName = { family: 'Inter', style: 'Regular' };
  wcagLabel.fills = [{ type: 'SOLID', color: contrastTextColor }];
  wcagRow.appendChild(wcagLabel);

  const wcagValue = figma.createText();
  wcagValue.name = 'WCAGValue';
  wcagValue.characters = '1.61 :1  Fail';
  wcagValue.fontSize = 10;
  wcagValue.fontName = { family: 'Inter', style: 'Semi Bold' };
  wcagValue.fills = [{ type: 'SOLID', color: contrastTextColor }];
  wcagRow.appendChild(wcagValue);

  // APCA row
  const apcaRow = figma.createFrame();
  apcaRow.name = 'APCARow';
  apcaRow.layoutMode = 'HORIZONTAL';
  apcaRow.primaryAxisSizingMode = 'FIXED';
  apcaRow.counterAxisSizingMode = 'AUTO';
  apcaRow.primaryAxisAlignItems = 'SPACE_BETWEEN';
  apcaRow.fills = [];
  apcaRow.itemSpacing = 8;
  contrastBox.appendChild(apcaRow);
  apcaRow.layoutSizingHorizontal = 'FILL';

  const apcaLabel = figma.createText();
  apcaLabel.name = 'APCALabel';
  apcaLabel.characters = 'APCA';
  apcaLabel.fontSize = 10;
  apcaLabel.fontName = { family: 'Inter', style: 'Regular' };
  apcaLabel.fills = [{ type: 'SOLID', color: contrastTextColor }];
  apcaRow.appendChild(apcaLabel);

  const apcaValue = figma.createText();
  apcaValue.name = 'APCAValue';
  apcaValue.characters = '25';
  apcaValue.fontSize = 10;
  apcaValue.fontName = { family: 'Inter', style: 'Semi Bold' };
  apcaValue.fills = [{ type: 'SOLID', color: contrastTextColor }];
  apcaRow.appendChild(apcaValue);

  const compTextArea = figma.createFrame();
  compTextArea.name = 'Info';
  compTextArea.layoutMode = 'VERTICAL';
  compTextArea.primaryAxisSizingMode = 'AUTO';
  compTextArea.paddingTop = 16;
  compTextArea.paddingBottom = 18;
  compTextArea.paddingLeft = 18;
  compTextArea.paddingRight = 18;
  compTextArea.itemSpacing = 10;
  compTextArea.fills = [];
  comp.appendChild(compTextArea);
  compTextArea.layoutSizingHorizontal = 'FILL';

  const compName = figma.createText();
  compName.name = 'Name';
  compName.characters = 'Color/100';
  compName.fontSize = 14;
  compName.fontName = { family: 'Inter', style: 'Semi Bold' };
  compName.fills = [{ type: 'SOLID', color: { r: 0.1, g: 0.1, b: 0.1 } }];
  compName.textAutoResize = 'HEIGHT';
  compTextArea.appendChild(compName);
  compName.layoutSizingHorizontal = 'FILL';

  const compDivider = figma.createRectangle();
  compDivider.name = 'divider';
  compDivider.resize(100, 1);
  compDivider.fills = [{ type: 'SOLID', color: { r: 0.78, g: 0.78, b: 0.78 } }];
  compTextArea.appendChild(compDivider);
  compDivider.layoutSizingHorizontal = 'FILL';

  for (const l of lines) {
    const txt = figma.createText();
    txt.name = 'Value';
    txt.characters = l;
    txt.fontSize = 12;
    txt.fontName = { family: 'Inter', style: 'Regular' };
    txt.fills = [{ type: 'SOLID', color: { r: 0.3, g: 0.3, b: 0.3 } }];
    txt.textAutoResize = 'HEIGHT';
    compTextArea.appendChild(txt);
    txt.layoutSizingHorizontal = 'FILL';
  }

  // Token badge
  const tokenBadge = figma.createFrame();
  tokenBadge.name = 'Token';
  tokenBadge.layoutMode = 'HORIZONTAL';
  tokenBadge.primaryAxisSizingMode = 'AUTO';
  tokenBadge.counterAxisSizingMode = 'AUTO';
  tokenBadge.paddingTop = 4;
  tokenBadge.paddingBottom = 4;
  tokenBadge.paddingLeft = 10;
  tokenBadge.paddingRight = 10;
  tokenBadge.cornerRadius = 6;
  tokenBadge.fills = [{ type: 'SOLID', color: { r: 0.94, g: 0.94, b: 0.94 } }];
  const tokenText = figma.createText();
  tokenText.name = 'TokenName';
  tokenText.characters = 'color-100';
  tokenText.fontSize = 11;
  tokenText.fontName = { family: 'Inter', style: 'Regular' };
  tokenText.fills = [{ type: 'SOLID', color: { r: 0.3, g: 0.3, b: 0.3 } }];
  tokenBadge.appendChild(tokenText);
  compTextArea.appendChild(tokenBadge);

  comp.x = getNextX(compPage);
  comp.y = 0;
  compPage.appendChild(comp);
  return comp;
}

async function createCardVertical(
  colorName: string,
  ramp: RampShade[],
  formats: string[],
  parent: FrameNode,
  comp: ComponentNode,
  nameFormat: string,
  isDark = false,
  sectionTitle?: string
): Promise<void> {
  const CARD_W = 200;
  const COLS = 3;

  // Title
  const titleWrap = figma.createFrame();
  titleWrap.name = 'Title';
  titleWrap.layoutMode = 'VERTICAL';
  titleWrap.primaryAxisSizingMode = 'AUTO';
  titleWrap.paddingTop = 4;
  titleWrap.paddingBottom = 8;
  titleWrap.fills = [];
  const titleText = figma.createText();
  titleText.characters = sectionTitle !== undefined ? sectionTitle : colorName;
  titleText.fontSize = 18;
  titleText.fontName = { family: 'Inter', style: 'Bold' };
  titleText.fills = [{ type: 'SOLID', color: isDark ? { r: 0.95, g: 0.95, b: 0.95 } : { r: 0.1, g: 0.1, b: 0.1 } }];
  titleWrap.appendChild(titleText);
  parent.appendChild(titleWrap);
  titleWrap.layoutSizingHorizontal = 'FILL';

  // Grid container
  const grid = figma.createFrame();
  grid.name = 'Grid';
  grid.fills = [];
  grid.clipsContent = false;
  grid.layoutMode = 'HORIZONTAL';
  grid.layoutWrap = 'WRAP';
  grid.counterAxisSizingMode = 'AUTO';
  grid.primaryAxisSizingMode = 'FIXED';
  grid.resize(COLS * CARD_W + (COLS - 1) * 16, 100);
  grid.itemSpacing = 16;
  grid.counterAxisSpacing = 16;
  parent.appendChild(grid);
  grid.layoutSizingHorizontal = 'FILL';

  // ── Instances for each shade ──
  for (const shade of ramp) {
    const lines = buildInfoLines(shade, formats);

    const inst = comp.createInstance();
    inst.name = `${colorName}/${shade.step}`;
    grid.appendChild(inst);

    // Dark mode card styling
    if (isDark) {
      inst.fills = [{ type: 'SOLID', color: { r: 0.15, g: 0.15, b: 0.15 } }];
      inst.strokes = [{ type: 'SOLID', color: { r: 0.25, g: 0.25, b: 0.25 } }];
    }

    // Override swatch
    const sw = inst.children[0] as FrameNode;
    sw.fills = [{ type: 'SOLID', color: { r: shade.r, g: shade.g, b: shade.b } }];

    // Override contrast info
    const contrastBox = sw.children[0] as FrameNode;
    const wcagRow = contrastBox.children[0] as FrameNode;
    const apcaRow = contrastBox.children[1] as FrameNode;

    // Adapt text/overlay color to swatch luminance
    const lum = 0.2126 * shade.r + 0.7152 * shade.g + 0.0722 * shade.b;
    const fgR = lum > 0.45 ? 0 : 1;
    const fgG = lum > 0.45 ? 0 : 1;
    const fgB = lum > 0.45 ? 0 : 1;
    const ratio = wcagContrastRatio(shade.r, shade.g, shade.b, fgR, fgG, fgB);
    const level = wcagLevel(ratio);
    const apca = calcAPCA(shade.r, shade.g, shade.b, fgR, fgG, fgB);

    (wcagRow.children[1] as TextNode).characters = `${ratio.toFixed(2)} :1  ${level}`;
    (apcaRow.children[1] as TextNode).characters = `${apca} ${apca >= 60 ? '\u2713' : '\u2717'}`;

    const cTextFills = [{ type: 'SOLID' as const, color: { r: fgR, g: fgG, b: fgB } }];
    (wcagRow.children[0] as TextNode).fills = cTextFills;
    (wcagRow.children[1] as TextNode).fills = cTextFills;
    (apcaRow.children[0] as TextNode).fills = cTextFills;
    (apcaRow.children[1] as TextNode).fills = cTextFills;

    // Override texts
    const info = inst.children[1] as FrameNode;
    const nameNode = info.children[0] as TextNode;
    nameNode.characters = `${colorName}/${shade.step}`;
    if (isDark) nameNode.fills = [{ type: 'SOLID', color: { r: 0.95, g: 0.95, b: 0.95 } }];

    // children[1] = divider, skip
    if (isDark) {
      const divider = info.children[1] as RectangleNode;
      divider.fills = [{ type: 'SOLID', color: { r: 0.3, g: 0.3, b: 0.3 } }];
    }
    for (let j = 0; j < lines.length; j++) {
      const valNode = info.children[j + 2] as TextNode;
      valNode.characters = lines[j];
      if (isDark) valNode.fills = [{ type: 'SOLID', color: { r: 0.6, g: 0.6, b: 0.6 } }];
    }

    // Override token name
    const tokenBadge = info.children[info.children.length - 1] as FrameNode;
    (tokenBadge.children[0] as TextNode).characters = formatTokenName(colorName, shade.step, nameFormat);
    if (isDark) {
      tokenBadge.fills = [{ type: 'SOLID', color: { r: 0.2, g: 0.2, b: 0.2 } }];
      (tokenBadge.children[0] as TextNode).fills = [{ type: 'SOLID', color: { r: 0.7, g: 0.7, b: 0.7 } }];
    }
  }

}

// --- MODE: List ---

function buildListComponent(
  formats: string[],
  compPage: PageNode
): ComponentNode {
  const fmtColWidth: Record<string, number> = {
    hex: 90, rgb: 110, hsl: 110, oklch: 110,
  };
  const shade: RampShade = { step: 100, r: 0.8, g: 0.8, b: 0.8, hex: 'CCCCCC', hslH: 0, hslS: 0, hslL: 80, rgb255: { r: 204, g: 204, b: 204 }, oklchL: 83, oklchC: 0, oklchH: 0 };

  const comp = figma.createComponent();
  comp.name = 'Color';
  comp.layoutMode = 'HORIZONTAL';
  comp.primaryAxisSizingMode = 'AUTO';
  comp.counterAxisSizingMode = 'AUTO';
  comp.paddingTop = 10;
  comp.paddingBottom = 10;
  comp.paddingLeft = 16;
  comp.paddingRight = 16;
  comp.itemSpacing = 16;
  comp.counterAxisAlignItems = 'CENTER';
  comp.cornerRadius = 10;
  comp.fills = [{ type: 'SOLID', color: { r: 0.96, g: 0.96, b: 0.96 } }];

  const compCircle = figma.createEllipse();
  compCircle.name = 'Swatch';
  compCircle.resize(36, 36);
  compCircle.fills = [{ type: 'SOLID', color: { r: shade.r, g: shade.g, b: shade.b } }];
  comp.appendChild(compCircle);

  const compName = figma.createText();
  compName.name = 'Name';
  compName.characters = 'Color 100';
  compName.fontSize = 14;
  compName.fontName = { family: 'Inter', style: 'Semi Bold' };
  compName.fills = [{ type: 'SOLID', color: { r: 0.1, g: 0.1, b: 0.1 } }];
  compName.resize(130, compName.height);
  comp.appendChild(compName);

  for (const fmt of formats) {
    let val = '';
    switch (fmt) {
      case 'hex': val = `#${shade.hex.toUpperCase()}`; break;
      case 'rgb': val = `${shade.rgb255.r}, ${shade.rgb255.g}, ${shade.rgb255.b}`; break;
      case 'hsl': val = `${shade.hslH}, ${shade.hslS}%, ${shade.hslL}%`; break;
      case 'oklch': val = `${shade.oklchL}%, ${shade.oklchC}, ${shade.oklchH}`; break;
    }
    const valText = figma.createText();
    valText.name = 'Value';
    valText.characters = val;
    valText.fontSize = 11;
    valText.fontName = { family: 'Inter', style: 'Regular' };
    valText.fills = [{ type: 'SOLID', color: { r: 0.45, g: 0.45, b: 0.45 } }];
    valText.resize(fmtColWidth[fmt] || 100, valText.height);
    valText.textAlignHorizontal = 'LEFT';
    comp.appendChild(valText);
  }

  // WCAG + APCA
  const listWcag = figma.createText();
  listWcag.name = 'WCAG';
  listWcag.characters = 'WCAG 2: 1.61 :1  Fail';
  listWcag.fontSize = 11;
  listWcag.fontName = { family: 'Inter', style: 'Regular' };
  listWcag.fills = [{ type: 'SOLID', color: { r: 0.45, g: 0.45, b: 0.45 } }];
  listWcag.resize(160, listWcag.height);
  comp.appendChild(listWcag);

  const listApca = figma.createText();
  listApca.name = 'APCA';
  listApca.characters = 'APCA: 25';
  listApca.fontSize = 11;
  listApca.fontName = { family: 'Inter', style: 'Regular' };
  listApca.fills = [{ type: 'SOLID', color: { r: 0.45, g: 0.45, b: 0.45 } }];
  listApca.resize(80, listApca.height);
  comp.appendChild(listApca);

  // Token badge
  const tokenBadge = figma.createFrame();
  tokenBadge.name = 'Token';
  tokenBadge.layoutMode = 'HORIZONTAL';
  tokenBadge.primaryAxisSizingMode = 'AUTO';
  tokenBadge.counterAxisSizingMode = 'AUTO';
  tokenBadge.paddingTop = 4;
  tokenBadge.paddingBottom = 4;
  tokenBadge.paddingLeft = 10;
  tokenBadge.paddingRight = 10;
  tokenBadge.cornerRadius = 6;
  tokenBadge.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }];
  const tokenText = figma.createText();
  tokenText.name = 'TokenName';
  tokenText.characters = 'color-100';
  tokenText.fontSize = 11;
  tokenText.fontName = { family: 'Inter', style: 'Regular' };
  tokenText.fills = [{ type: 'SOLID', color: { r: 0.3, g: 0.3, b: 0.3 } }];
  tokenBadge.appendChild(tokenText);
  comp.appendChild(tokenBadge);

  comp.x = getNextX(compPage);
  comp.y = 0;
  compPage.appendChild(comp);
  return comp;
}

async function createList(
  colorName: string,
  ramp: RampShade[],
  formats: string[],
  parent: FrameNode,
  comp: ComponentNode,
  nameFormat: string,
  isDark = false,
  sectionTitle?: string
): Promise<void> {
  const fmtLabels: Record<string, string> = {
    hex: 'HEX', rgb: 'RGB', hsl: 'HSL', oklch: 'OKLCH',
  };
  const fmtColWidth: Record<string, number> = {
    hex: 90, rgb: 110, hsl: 110, oklch: 110,
  };

  // Title
  const titleWrap = figma.createFrame();
  titleWrap.name = 'Title';
  titleWrap.layoutMode = 'VERTICAL';
  titleWrap.primaryAxisSizingMode = 'AUTO';
  titleWrap.paddingTop = 4;
  titleWrap.paddingBottom = 8;
  titleWrap.fills = [];
  const titleText = figma.createText();
  titleText.characters = sectionTitle !== undefined ? sectionTitle : colorName;
  titleText.fontSize = 18;
  titleText.fontName = { family: 'Inter', style: 'Bold' };
  titleText.fills = [{ type: 'SOLID', color: isDark ? { r: 0.95, g: 0.95, b: 0.95 } : { r: 0.1, g: 0.1, b: 0.1 } }];
  titleWrap.appendChild(titleText);
  parent.appendChild(titleWrap);
  titleWrap.layoutSizingHorizontal = 'FILL';

  const headerTextColor = isDark ? { r: 0.55, g: 0.55, b: 0.55 } : { r: 0.5, g: 0.5, b: 0.5 };

  // Header row
  const headerRow = figma.createFrame();
  headerRow.name = 'Header';
  headerRow.layoutMode = 'HORIZONTAL';
  headerRow.primaryAxisSizingMode = 'AUTO';
  headerRow.counterAxisSizingMode = 'AUTO';
  headerRow.paddingTop = 8;
  headerRow.paddingBottom = 8;
  headerRow.paddingLeft = 16;
  headerRow.paddingRight = 16;
  headerRow.itemSpacing = 16;
  headerRow.counterAxisAlignItems = 'CENTER';
  headerRow.fills = [];
  parent.appendChild(headerRow);

  const spacer = figma.createFrame();
  spacer.name = 'spacer';
  spacer.resize(36, 1);
  spacer.fills = [];
  headerRow.appendChild(spacer);

  const headerName = figma.createText();
  headerName.characters = 'Name';
  headerName.fontSize = 11;
  headerName.fontName = { family: 'Inter', style: 'Bold' };
  headerName.fills = [{ type: 'SOLID', color: headerTextColor }];
  headerName.resize(130, headerName.height);
  headerRow.appendChild(headerName);

  for (const fmt of formats) {
    if (!fmtLabels[fmt]) continue;
    const hText = figma.createText();
    hText.characters = fmtLabels[fmt];
    hText.fontSize = 11;
    hText.fontName = { family: 'Inter', style: 'Bold' };
    hText.fills = [{ type: 'SOLID', color: { r: 0.5, g: 0.5, b: 0.5 } }];
    hText.resize(fmtColWidth[fmt] || 100, hText.height);
    hText.textAlignHorizontal = 'LEFT';
    headerRow.appendChild(hText);
  }

  const headerWcag = figma.createText();
  headerWcag.characters = 'WCAG 2';
  headerWcag.fontSize = 11;
  headerWcag.fontName = { family: 'Inter', style: 'Bold' };
  headerWcag.fills = [{ type: 'SOLID', color: { r: 0.5, g: 0.5, b: 0.5 } }];
  headerWcag.resize(160, headerWcag.height);
  headerRow.appendChild(headerWcag);

  const headerApca = figma.createText();
  headerApca.characters = 'APCA';
  headerApca.fontSize = 11;
  headerApca.fontName = { family: 'Inter', style: 'Bold' };
  headerApca.fills = [{ type: 'SOLID', color: { r: 0.5, g: 0.5, b: 0.5 } }];
  headerApca.resize(80, headerApca.height);
  headerRow.appendChild(headerApca);

  const headerToken = figma.createText();
  headerToken.characters = 'Token';
  headerToken.fontSize = 11;
  headerToken.fontName = { family: 'Inter', style: 'Bold' };
  headerToken.fills = [{ type: 'SOLID', color: { r: 0.5, g: 0.5, b: 0.5 } }];
  headerRow.appendChild(headerToken);

  // ── Instances for each shade ──
  for (const shade of ramp) {
    const inst = comp.createInstance();
    inst.name = `${colorName} ${shade.step}`;
    parent.appendChild(inst);

    // Dark row styling
    if (isDark) {
      inst.fills = [{ type: 'SOLID', color: { r: 0.18, g: 0.18, b: 0.18 } }];
    }

    // Override circle swatch
    const circle = inst.children[0] as EllipseNode;
    circle.fills = [{ type: 'SOLID', color: { r: shade.r, g: shade.g, b: shade.b } }];
    const luminance = 0.2126 * shade.r + 0.7152 * shade.g + 0.0722 * shade.b;
    if (isDark) {
      if (luminance < 0.15) {
        circle.strokes = [{ type: 'SOLID', color: { r: 0.3, g: 0.3, b: 0.3 } }];
        circle.strokeWeight = 1;
      } else {
        circle.strokes = [];
      }
    } else {
      if (luminance > 0.85) {
        circle.strokes = [{ type: 'SOLID', color: { r: 0.8, g: 0.8, b: 0.8 } }];
        circle.strokeWeight = 1;
      } else {
        circle.strokes = [];
      }
    }

    // Override name
    const nameNode = inst.children[1] as TextNode;
    nameNode.characters = `${colorName} ${shade.step}`;
    if (isDark) nameNode.fills = [{ type: 'SOLID', color: { r: 0.95, g: 0.95, b: 0.95 } }];

    // Override value columns
    let valIdx = 2;
    for (const fmt of formats) {
      let val = '';
      switch (fmt) {
        case 'hex': val = `#${shade.hex.toUpperCase()}`; break;
        case 'rgb': val = `${shade.rgb255.r}, ${shade.rgb255.g}, ${shade.rgb255.b}`; break;
        case 'hsl': val = `${shade.hslH}, ${shade.hslS}%, ${shade.hslL}%`; break;
        case 'oklch': val = `${shade.oklchL}%, ${shade.oklchC}, ${shade.oklchH}`; break;
      }
      const valNode = inst.children[valIdx] as TextNode;
      valNode.characters = val;
      if (isDark) valNode.fills = [{ type: 'SOLID', color: { r: 0.55, g: 0.55, b: 0.55 } }];
      valIdx++;
    }

    // Override WCAG + APCA
    const fgR = luminance > 0.45 ? 0 : 1;
    const fgG = luminance > 0.45 ? 0 : 1;
    const fgB = luminance > 0.45 ? 0 : 1;
    const ratio = wcagContrastRatio(shade.r, shade.g, shade.b, fgR, fgG, fgB);
    const level = wcagLevel(ratio);
    const apca = calcAPCA(shade.r, shade.g, shade.b, fgR, fgG, fgB);
    const wcagNode = inst.children[valIdx] as TextNode;
    const apcaNode = inst.children[valIdx + 1] as TextNode;
    wcagNode.characters = `WCAG 2: ${ratio.toFixed(2)} :1  ${level}`;
    apcaNode.characters = `APCA: ${apca} ${apca >= 60 ? '\u2713' : '\u2717'}`;
    if (isDark) {
      wcagNode.fills = [{ type: 'SOLID', color: { r: 0.55, g: 0.55, b: 0.55 } }];
      apcaNode.fills = [{ type: 'SOLID', color: { r: 0.55, g: 0.55, b: 0.55 } }];
    }

    // Override token name
    const tokenBadge = inst.children[inst.children.length - 1] as FrameNode;
    (tokenBadge.children[0] as TextNode).characters = formatTokenName(colorName, shade.step, nameFormat);
    if (isDark) {
      tokenBadge.fills = [{ type: 'SOLID', color: { r: 0.22, g: 0.22, b: 0.22 } }];
      (tokenBadge.children[0] as TextNode).fills = [{ type: 'SOLID', color: { r: 0.7, g: 0.7, b: 0.7 } }];
    }
  }

}

// --- Name format helper ---

function formatTokenName(colorName: string, step: number, nameFormat: string): string {
  const base = colorName.toLowerCase().replace(/\s+/g, '-');
  switch (nameFormat) {
    case 'camel': {
      const parts = base.split('-');
      return parts[0] + parts.slice(1).map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join('') + step;
    }
    case 'pascal': {
      const parts = base.split('-');
      return parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join('') + step;
    }
    case 'snake':
      return `${base.replace(/-/g, '_')}_${step}`;
    case 'kebab':
    default:
      return `${base}-${step}`;
  }
}

// --- Code syntax helper ---

function codeSyntaxForVariable(colorName: string, step: number, codeSyntax: string): string {
  const kebab = `${colorName.toLowerCase().replace(/\s+/g, '-')}-${step}`;
  switch (codeSyntax) {
    case 'ios':
      return `Color.${colorName.replace(/\s+/g, '')}${step}`;
    case 'android':
      return `R.color.${colorName.toLowerCase().replace(/\s+/g, '_')}_${step}`;
    case 'web':
    default:
      return `var(--${kebab})`;
  }
}

// --- Styles ---

async function createPaintStyles(colorName: string, ramp: RampShade[]): Promise<void> {
  for (const shade of ramp) {
    const style = figma.createPaintStyle();
    style.name = `${colorName}/${shade.step}`;
    style.paints = [{ type: 'SOLID', color: { r: shade.r, g: shade.g, b: shade.b } }];
  }
}

// --- Variables ---

async function createColorVariables(
  colorName: string,
  lightRamp: RampShade[],
  darkRamp: RampShade[] | null,
  tokenType: string,
  modeLight: boolean,
  modeDark: boolean,
  codeSyntax: string,
  autoDesc: boolean,
  descText: string
): Promise<void> {
  const collectionName = tokenType === 'specific' ? 'specific' : 'global';
  const collections = await figma.variables.getLocalVariableCollectionsAsync();
  let collection = collections.find((c) => c.name === collectionName);

  if (!collection) {
    collection = figma.variables.createVariableCollection(collectionName);
    // Rename default mode
    if (modeLight) {
      collection.renameMode(collection.modes[0].modeId, 'Light');
    } else if (modeDark) {
      collection.renameMode(collection.modes[0].modeId, 'Dark');
    }
    // Add second mode if both are checked
    if (modeLight && modeDark) {
      collection.addMode('Dark');
    }
  }

  // Find mode IDs
  let lightModeId: string | null = null;
  let darkModeId: string | null = null;
  for (const m of collection.modes) {
    if (m.name === 'Light') lightModeId = m.modeId;
    if (m.name === 'Dark') darkModeId = m.modeId;
  }
  // Fallback: if only one mode exists, use it
  if (!lightModeId && !darkModeId && collection.modes.length > 0) {
    if (modeLight) lightModeId = collection.modes[0].modeId;
    else if (modeDark) darkModeId = collection.modes[0].modeId;
  }

  for (let i = 0; i < lightRamp.length; i++) {
    const shade = lightRamp[i];
    // Path: global/color/{colorName}/{step}
    const stepLabel = shade.isBase ? `${shade.step} (base)` : `${shade.step}`;
    const varName = `${collectionName}/color/${colorName}/${stepLabel}`;
    const variable = figma.variables.createVariable(varName, collection, 'COLOR');

    if (lightModeId) {
      variable.setValueForMode(lightModeId, { r: shade.r, g: shade.g, b: shade.b, a: 1 });
    }
    if (darkModeId && darkRamp) {
      const darkShade = darkRamp[i];
      variable.setValueForMode(darkModeId, { r: darkShade.r, g: darkShade.g, b: darkShade.b, a: 1 });
    } else if (darkModeId) {
      variable.setValueForMode(darkModeId, { r: shade.r, g: shade.g, b: shade.b, a: 1 });
    }

    // Set code syntax
    variable.setVariableCodeSyntax('WEB', codeSyntaxForVariable(colorName, shade.step, 'web'));
    variable.setVariableCodeSyntax('ANDROID', codeSyntaxForVariable(colorName, shade.step, 'android'));
    variable.setVariableCodeSyntax('iOS', codeSyntaxForVariable(colorName, shade.step, 'ios'));

    // Set description
    if (autoDesc && descText) {
      variable.description = descText;
    }
  }
}

// --- Pick color ---

function pickColorFromSelection(): void {
  const selection = figma.currentPage.selection;
  if (selection.length === 0) {
    figma.notify('Select an element with a fill color first');
    return;
  }

  const node = selection[0];
  if ('fills' in node) {
    const fills = (node as GeometryMixin).fills;
    if (Array.isArray(fills) && fills.length > 0 && fills[0].type === 'SOLID') {
      const color = fills[0].color;
      figma.ui.postMessage({
        type: 'picked-color',
        hex: rgbToHex(color.r, color.g, color.b),
        name: node.name || '',
      });
      return;
    }
  }

  figma.notify('Selected element has no solid fill');
}

// --- Main handler ---

figma.ui.onmessage = async (msg: { type: string } & Record<string, unknown>) => {
  if (msg.type === 'generate') {
    const { colors, variantCount, displayMode, formats, tokenType, dsName, nameFormat, modeLight, modeDark, codeSyntax, autoDesc, descText, addToStyles, addToVariables } =
      msg as unknown as GenerateMessage;

    const activeFormats = formats.length > 0 ? formats : ['hex'];
    const mode = displayMode || 'card-horizontal';

    await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
    await figma.loadFontAsync({ family: 'Inter', style: 'Semi Bold' });
    await figma.loadFontAsync({ family: 'Inter', style: 'Bold' });

    // ── Components page ──
    const COMP_PAGE_NAME = '_ColorPaletteMaker_Components';
    let compPage = figma.root.children.find((p) => p.name === COMP_PAGE_NAME) as PageNode | undefined;
    if (!compPage) {
      compPage = figma.createPage();
      compPage.name = COMP_PAGE_NAME;
    }

    // ── Create outer frame (fixed width = user can resize, auto height) ──
    const frame = figma.createFrame();
    frame.name = 'Color Palette';
    frame.fills = [{ type: 'SOLID', color: { r: 0.96, g: 0.96, b: 0.96 } }];
    frame.cornerRadius = 14;
    frame.clipsContent = true;
    frame.layoutMode = 'VERTICAL';
    frame.primaryAxisSizingMode = 'AUTO';
    const bothModes = modeLight && modeDark;
    const isListDual = mode === 'list' && bothModes;
    frame.counterAxisSizingMode = mode === 'list' ? 'AUTO' : 'FIXED';
    frame.itemSpacing = 0;

    // Default width for card modes
    if (bothModes) {
      if (mode === 'card-horizontal') {
        frame.resize(400 * 2 + 16 + 48, 100);
      } else if (mode === 'card-vertical') {
        frame.resize(456 * 2 + 16 + 48, 100);
      }
    } else {
      if (mode === 'card-horizontal') {
        const cols = Math.min(colors.length, 3);
        frame.resize(cols * 400 + (cols > 1 ? (cols - 1) * 32 : 0) + 48, 100);
      } else if (mode === 'card-vertical') {
        frame.resize(3 * 200 + 2 * 16 + 40 + 48, 100);
      }
    }

    // ── Doc header ──
    const docHeader = figma.createFrame();
    docHeader.name = 'Header';
    docHeader.layoutMode = 'VERTICAL';
    docHeader.primaryAxisSizingMode = 'AUTO';
    docHeader.counterAxisSizingMode = 'AUTO';
    docHeader.paddingTop = 48;
    docHeader.paddingBottom = 48;
    docHeader.paddingLeft = 48;
    docHeader.paddingRight = 48;
    docHeader.itemSpacing = 8;
    docHeader.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }];
    frame.appendChild(docHeader);
    docHeader.layoutSizingHorizontal = 'FILL';

    const tokenLabel = figma.createText();
    tokenLabel.name = 'TokenType';
    tokenLabel.characters = tokenType === 'specific' ? 'specific' : 'global';
    tokenLabel.fontSize = 12;
    tokenLabel.fontName = { family: 'Inter', style: 'Regular' };
    tokenLabel.fills = [{ type: 'SOLID', color: { r: 0.7, g: 0.7, b: 0.7 } }];
    docHeader.appendChild(tokenLabel);

    const docTitle = figma.createText();
    docTitle.name = 'Title';
    docTitle.characters = 'Color';
    docTitle.fontSize = 36;
    docTitle.fontName = { family: 'Inter', style: 'Bold' };
    docTitle.fills = [{ type: 'SOLID', color: { r: 0.1, g: 0.1, b: 0.1 } }];
    docHeader.appendChild(docTitle);

    if (dsName) {
      const dsRow = figma.createFrame();
      dsRow.name = 'DesignSystem';
      dsRow.layoutMode = 'HORIZONTAL';
      dsRow.primaryAxisSizingMode = 'AUTO';
      dsRow.counterAxisSizingMode = 'AUTO';
      dsRow.itemSpacing = 10;
      dsRow.counterAxisAlignItems = 'CENTER';
      dsRow.paddingTop = 4;
      dsRow.fills = [];

      const dsCircle = figma.createEllipse();
      dsCircle.name = 'Logo';
      dsCircle.resize(28, 28);
      dsCircle.fills = [{ type: 'SOLID', color: { r: 0.85, g: 0.85, b: 0.85 } }];
      dsRow.appendChild(dsCircle);

      const dsText = figma.createText();
      dsText.name = 'DSName';
      dsText.characters = dsName;
      dsText.fontSize = 18;
      dsText.fontName = { family: 'Inter', style: 'Semi Bold' };
      dsText.fills = [{ type: 'SOLID', color: { r: 0.2, g: 0.2, b: 0.2 } }];
      dsRow.appendChild(dsText);

      docHeader.appendChild(dsRow);
    }

    // ── Content area ──
    const content = figma.createFrame();
    content.name = 'Content';
    content.paddingTop = 24;
    content.paddingBottom = 24;
    content.paddingLeft = 24;
    content.paddingRight = 24;
    content.counterAxisSizingMode = 'AUTO';

    if (bothModes) {
      content.fills = [];
      content.layoutMode = 'HORIZONTAL';
      content.layoutWrap = 'WRAP';
      content.primaryAxisSizingMode = isListDual ? 'AUTO' : 'FIXED';
      content.itemSpacing = 32;
      content.counterAxisSpacing = 32;
    } else {
      content.fills = [];
      content.layoutMode = 'HORIZONTAL';
      content.layoutWrap = 'WRAP';
      content.primaryAxisSizingMode = 'FIXED';
      content.itemSpacing = 32;
      content.counterAxisSpacing = 32;
    }

    frame.appendChild(content);
    if (!isListDual) content.layoutSizingHorizontal = 'FILL';

    // ── Build one component for this mode ──
    let comp: ComponentNode;
    if (mode === 'card-vertical') {
      comp = buildCardVerticalComponent(activeFormats, compPage);
    } else if (mode === 'list') {
      comp = buildListComponent(activeFormats, compPage);
    } else {
      comp = buildCardHorizontalComponent(activeFormats, compPage);
    }

    // Helper to create a section for a color ramp
    async function renderSection(
      colorName: string, ramp: RampShade[], parentFrame: FrameNode, isDark: boolean
    ) {
      const section = figma.createFrame();
      section.name = colorName;
      section.fills = [{ type: 'SOLID', color: isDark ? { r: 0.11, g: 0.11, b: 0.11 } : { r: 1, g: 1, b: 1 } }];
      section.cornerRadius = 14;
      section.paddingTop = 20;
      section.paddingBottom = 20;
      section.paddingLeft = 20;
      section.paddingRight = 20;
      section.layoutMode = 'VERTICAL';
      section.primaryAxisSizingMode = 'AUTO';
      if (mode === 'card-horizontal') {
        section.counterAxisSizingMode = 'FIXED';
        section.resize(400, 100);
      } else if (mode === 'card-vertical') {
        section.counterAxisSizingMode = 'FIXED';
        section.resize(3 * 200 + 2 * 16 + 40, 100);
      } else {
        section.counterAxisSizingMode = 'AUTO';
      }
      section.itemSpacing = mode === 'list' ? 8 : 12;
      parentFrame.appendChild(section);

      // Responsive: FILL + maxWidth so sections shrink but never stretch beyond natural size
      if (mode === 'card-horizontal') {
        section.layoutSizingHorizontal = 'FILL';
        section.maxWidth = 400;
        section.minWidth = 300;
      } else if (mode === 'card-vertical') {
        section.layoutSizingHorizontal = 'FILL';
        section.maxWidth = 3 * 200 + 2 * 16 + 40;
        section.minWidth = 240;
      }

      if (mode === 'card-vertical') {
        await createCardVertical(colorName, ramp, activeFormats, section, comp, nameFormat, isDark);
      } else if (mode === 'list') {
        await createList(colorName, ramp, activeFormats, section, comp, nameFormat, isDark);
      } else {
        await createCardHorizontal(colorName, ramp, activeFormats, section, comp, nameFormat, isDark);
      }
    }

    // ── Generate color sections ──
    if (bothModes) {
      // Dual mode: light and dark side by side for each color
      for (const color of colors) {
        const lightRamp = generateRamp(color.hex, variantCount);
        const darkRamp = generateDarkRamp(color.hex, variantCount);

        // Color wrapper
        const colorWrapper = figma.createFrame();
        colorWrapper.name = color.name;
        colorWrapper.fills = [];
        colorWrapper.layoutMode = 'VERTICAL';
        colorWrapper.primaryAxisSizingMode = 'AUTO';
        colorWrapper.itemSpacing = 16;

        if (isListDual) {
          colorWrapper.counterAxisSizingMode = 'AUTO';
        }

        content.appendChild(colorWrapper);

        if (!isListDual) {
          colorWrapper.layoutSizingHorizontal = 'FILL';
          if (mode === 'card-horizontal') {
            colorWrapper.minWidth = 380;
          } else if (mode === 'card-vertical') {
            colorWrapper.minWidth = 456;
          }
        }

        // Color title
        const colorTitle = figma.createText();
        colorTitle.characters = color.name;
        colorTitle.fontSize = 22;
        colorTitle.fontName = { family: 'Inter', style: 'Bold' };
        colorTitle.fills = [{ type: 'SOLID', color: { r: 0.1, g: 0.1, b: 0.1 } }];
        colorWrapper.appendChild(colorTitle);

        // Modes row (light + dark side by side)
        const modesRow = figma.createFrame();
        modesRow.name = 'Modes';
        modesRow.fills = [];
        modesRow.layoutMode = 'HORIZONTAL';
        modesRow.primaryAxisSizingMode = isListDual ? 'AUTO' : 'FIXED';
        modesRow.counterAxisSizingMode = 'AUTO';
        modesRow.itemSpacing = 16;
        modesRow.layoutWrap = 'WRAP';
        modesRow.counterAxisSpacing = 16;
        colorWrapper.appendChild(modesRow);
        if (!isListDual) modesRow.layoutSizingHorizontal = 'FILL';

        // Light column
        const lightCol = figma.createFrame();
        lightCol.name = 'Light';
        lightCol.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }];
        lightCol.layoutMode = 'VERTICAL';
        lightCol.primaryAxisSizingMode = 'AUTO';
        lightCol.counterAxisSizingMode = isListDual ? 'AUTO' : 'FIXED';
        lightCol.itemSpacing = mode === 'list' ? 8 : 12;
        lightCol.cornerRadius = 14;
        lightCol.paddingTop = 20;
        lightCol.paddingBottom = 20;
        lightCol.paddingLeft = 20;
        lightCol.paddingRight = 20;
        if (!isListDual) {
          lightCol.minWidth = 300;
          lightCol.clipsContent = true;
        }
        modesRow.appendChild(lightCol);
        if (!isListDual) lightCol.layoutSizingHorizontal = 'FILL';

        if (mode === 'card-vertical') {
          await createCardVertical(color.name, lightRamp, activeFormats, lightCol, comp, nameFormat, false, 'Light');
        } else if (mode === 'list') {
          await createList(color.name, lightRamp, activeFormats, lightCol, comp, nameFormat, false, 'Light');
        } else {
          await createCardHorizontal(color.name, lightRamp, activeFormats, lightCol, comp, nameFormat, false, 'Light');
        }

        // Dark column
        const darkCol = figma.createFrame();
        darkCol.name = 'Dark';
        darkCol.fills = [{ type: 'SOLID', color: { r: 0.11, g: 0.11, b: 0.11 } }];
        darkCol.layoutMode = 'VERTICAL';
        darkCol.primaryAxisSizingMode = 'AUTO';
        darkCol.counterAxisSizingMode = isListDual ? 'AUTO' : 'FIXED';
        darkCol.itemSpacing = mode === 'list' ? 8 : 12;
        darkCol.cornerRadius = 14;
        darkCol.paddingTop = 20;
        darkCol.paddingBottom = 20;
        darkCol.paddingLeft = 20;
        darkCol.paddingRight = 20;
        if (!isListDual) {
          darkCol.minWidth = 300;
          darkCol.clipsContent = true;
        }
        modesRow.appendChild(darkCol);
        if (!isListDual) darkCol.layoutSizingHorizontal = 'FILL';

        if (mode === 'card-vertical') {
          await createCardVertical(color.name, darkRamp, activeFormats, darkCol, comp, nameFormat, true, 'Dark');
        } else if (mode === 'list') {
          await createList(color.name, darkRamp, activeFormats, darkCol, comp, nameFormat, true, 'Dark');
        } else {
          await createCardHorizontal(color.name, darkRamp, activeFormats, darkCol, comp, nameFormat, true, 'Dark');
        }

        // Variables & styles
        if (addToStyles) await createPaintStyles(color.name, lightRamp);
        if (addToVariables) await createColorVariables(color.name, lightRamp, darkRamp, tokenType, modeLight, modeDark, codeSyntax, autoDesc, descText);
      }
    } else {
      // Single mode (light only or dark only)
      const isDarkOnly = !modeLight && modeDark;
      for (const color of colors) {
        const ramp = isDarkOnly ? generateDarkRamp(color.hex, variantCount) : generateRamp(color.hex, variantCount);
        await renderSection(color.name, ramp, content, isDarkOnly);

        const lightRamp = generateRamp(color.hex, variantCount);
        const darkRamp = modeDark ? generateDarkRamp(color.hex, variantCount) : null;
        if (addToStyles) await createPaintStyles(color.name, lightRamp);
        if (addToVariables) await createColorVariables(color.name, lightRamp, darkRamp, tokenType, modeLight, modeDark, codeSyntax, autoDesc, descText);
      }
    }

    // Lock width for user resizing (list was AUTO to auto-size first)
    if (mode === 'list') {
      frame.counterAxisSizingMode = 'FIXED';
      if (bothModes) {
        content.primaryAxisSizingMode = 'FIXED';
        content.layoutSizingHorizontal = 'FILL';
        // Switch modesRows to FILL so columns can wrap inside each color
        for (const child of content.children) {
          if ('layoutMode' in child) {
            for (const sub of (child as FrameNode).children) {
              if ('layoutMode' in sub && (sub as FrameNode).name === 'Modes') {
                (sub as FrameNode).primaryAxisSizingMode = 'FIXED';
                (sub as FrameNode).layoutSizingHorizontal = 'FILL';
              }
            }
          }
        }
      }
    }

    frame.x = getNextX(figma.currentPage);
    frame.y = 0;
    figma.currentPage.appendChild(frame);
    figma.currentPage.selection = [frame];
    figma.viewport.scrollAndZoomIntoView([frame]);
    figma.notify(`Generated ${colors.length} color${colors.length > 1 ? 's' : ''} · ${variantCount} variants`);
  }

  if (msg.type === 'pick-color') pickColorFromSelection();
  if (msg.type === 'cancel') figma.closePlugin();
};
