/**
 * liquid-glass.ts
 *
 * Liquid Glass for the Web — 核心逻辑模块。
 * 依据《Liquid Glass for the Web — AI Agent 实现指南》实现：
 *   1. 表面函数与折射计算（Snell 定律简化）
 *   2. 位移贴图生成（canvas → blob URL，Safari 兼容）
 *   3. 高光贴图生成
 *   4. SVG 滤镜构建（feGaussianBlur + feDisplacementMap + feBlend）
 *
 * 核心突破（Jesse 方案）：不直接折射真实背景，而是折射「背景副本」，
 * 用 filter: url(#filter)（全浏览器支持）叠加在真实内容之上。
 */

/* ------------------------------------------------------------------ *
 * 1. 表面函数
 * 归一化距离 x: 0~1（0=中心, 1=边缘）→ 表面高度 0~1
 * ------------------------------------------------------------------ */

/** 凸超圆（Squircle）— Apple 风格，过渡柔和，默认表面函数。 */
export function convexSquircle(x: number): number {
  if (x >= 1) return 0;
  return Math.pow(1 - Math.pow(1 - x, 4), 1 / 4);
}

/** 凸圆形 — 球形弧面，边缘折射生硬。 */
export function convexCircle(x: number): number {
  if (x >= 1) return 0;
  return Math.sqrt(1 - Math.pow(1 - x, 2));
}

/** 凹形 — 碗状凹陷，光线向外发散。 */
export function concave(x: number): number {
  return 1 - convexSquircle(x);
}

function smootherstep(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** 唇形 — 边缘凸起、中心浅凹，混合凸凹。 */
export function lip(x: number): number {
  return convexSquircle(x) * (1 - smootherstep(x)) + concave(x) * smootherstep(x);
}

export type SurfaceFunction = (x: number) => number;

/* ------------------------------------------------------------------ *
 * 2. 折射向量计算（Snell 定律简化）
 * ------------------------------------------------------------------ */

export interface RefractionVector {
  angle: number;
  magnitude: number;
}

/**
 * 计算玻璃边缘某点的折射位移向量。
 * @param distanceFromEdge 归一化距离 (0=边缘, 1=中心)
 * @param surfaceFn 表面函数
 * @param ior 折射率 (典型值 1.3~1.5)
 */
export function calculateRefraction(
  distanceFromEdge: number,
  surfaceFn: SurfaceFunction,
  ior = 1.4,
): RefractionVector {
  const delta = 0.001;
  const y1 = surfaceFn(distanceFromEdge - delta);
  const y2 = surfaceFn(distanceFromEdge + delta);
  const derivative = (y2 - y1) / (2 * delta);

  const angle = Math.atan2(1, -derivative);

  const incidenceAngle = Math.abs(derivative);
  const sinRefracted = Math.sin(incidenceAngle) / ior;
  const refractedAngle = Math.asin(Math.min(sinRefracted, 1));
  const magnitude = Math.tan(refractedAngle);

  return { angle, magnitude };
}

/* ------------------------------------------------------------------ *
 * 3. 位移贴图生成
 * ------------------------------------------------------------------ */

/**
 * 生成位移贴图 canvas。
 * R 通道存 X 轴偏移，G 通道存 Y 轴偏移（128 = 中性无位移）。
 * @param size 贴图尺寸（默认 256，Safari 性能友好）
 * @param surfaceFn 表面函数
 * @param ior 折射率
 */
export function generateDisplacementMap(
  size = 256,
  surfaceFn: SurfaceFunction = convexSquircle,
  ior = 1.4,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const imageData = ctx.createImageData(size, size);
  const centerX = size / 2;
  const centerY = size / 2;
  const maxPixelRadius = size / 2;

  let maxMagnitude = 0;
  const displacements: Array<{ px: number; py: number; angle: number; magnitude: number }> = [];

  // 第一遍：计算所有折射位移向量的最大值
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dx = px - centerX;
      const dy = py - centerY;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const normalizedDistance = distance / maxPixelRadius;

      if (normalizedDistance >= 1) {
        displacements.push({ px, py, angle: 0, magnitude: 0 });
      } else {
        const { magnitude } = calculateRefraction(normalizedDistance, surfaceFn, ior);
        maxMagnitude = Math.max(maxMagnitude, magnitude);
        // 折射方向应指向内部（径向向内）
        const directionAngle = Math.atan2(dy, dx);
        displacements.push({ px, py, angle: directionAngle, magnitude });
      }
    }
  }

  // 第二遍：归一化并写入像素
  for (const d of displacements) {
    const idx = (d.py * size + d.px) * 4;
    if (d.magnitude === 0) {
      // 无位移 → R:128, G:128（中性灰）
      imageData.data[idx] = 128;
      imageData.data[idx + 1] = 128;
      imageData.data[idx + 2] = 128;
      imageData.data[idx + 3] = 255;
    } else {
      const normalizedMag = maxMagnitude > 0 ? d.magnitude / maxMagnitude : 0;
      const x = Math.cos(d.angle) * normalizedMag;
      const y = Math.sin(d.angle) * normalizedMag;
      // 映射到 0~255: 128 为中性，0 = -1, 255 = +1
      imageData.data[idx] = Math.round(128 + x * 127);
      imageData.data[idx + 1] = Math.round(128 + y * 127);
      imageData.data[idx + 2] = 128;
      imageData.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

/* ------------------------------------------------------------------ *
 * 4. 高光贴图生成
 * ------------------------------------------------------------------ */

/**
 * 生成高光贴图 canvas。白色区域 = 有高光（边缘越近越强），透明 = 无高光。
 */
export function generateHighlightMap(size = 256): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const imageData = ctx.createImageData(size, size);
  const centerX = size / 2;
  const centerY = size / 2;
  const maxPixelRadius = size / 2;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dx = px - centerX;
      const dy = py - centerY;
      const distance = Math.sqrt(dx * dx + dy * dy);
      const normalizedDistance = distance / maxPixelRadius;
      const idx = (py * size + px) * 4;

      if (normalizedDistance >= 1) {
        // 玻璃外：透明
        imageData.data[idx + 3] = 0;
      } else {
        // 玻璃内：边缘越近，高光越强
        const highlightIntensity = Math.max(0, 1 - normalizedDistance * 2) ** 2;
        const value = Math.round(highlightIntensity * 255);
        imageData.data[idx] = value;
        imageData.data[idx + 1] = value;
        imageData.data[idx + 2] = value;
        imageData.data[idx + 3] = Math.round(highlightIntensity * 255);
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

/* ------------------------------------------------------------------ *
 * 5. Blob URL 生成（⭐ Safari 兼容关键）
 * 必须用 canvas.toBlob() → URL.createObjectURL()，不能用 toDataURL()。
 * ------------------------------------------------------------------ */

export function canvasToBlobUrl(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(URL.createObjectURL(blob));
      } else {
        reject(new Error('Failed to create blob from canvas'));
      }
    }, 'image/png');
  });
}

/* ------------------------------------------------------------------ *
 * 6. SVG 滤镜构建
 * ------------------------------------------------------------------ */

export interface LiquidGlassFilterOptions {
  /** 位移贴图 blob URL */
  displacementUrl: string;
  /** 高光贴图 blob URL */
  highlightUrl: string;
  /** 贴图分辨率（与生成尺寸一致），默认 256 */
  resolution?: number;
  /** 折射位移强度（像素），默认 50 */
  scale?: number;
  /** 磨砂模糊量（stdDeviation），默认 8 */
  blur?: number;
  /** 高光不透明度 (0~1)，默认 0.4 */
  highlightOpacity?: number;
}

export interface LiquidGlassFilterHandle {
  filterId: string;
  svgElement: SVGElement;
  /** 更新折射位移强度 */
  setScale: (scale: number) => void;
  /** 销毁：移除 SVG 节点 */
  destroy: () => void;
}

/**
 * 创建并注入 SVG 滤镜到 document.body。
 * 滤镜链：feGaussianBlur(磨砂) → feDisplacementMap(折射) → feBlend screen(高光)。
 */
export function createLiquidGlassFilter(opts: LiquidGlassFilterOptions): LiquidGlassFilterHandle {
  const svgNS = 'http://www.w3.org/2000/svg';
  const {
    displacementUrl,
    highlightUrl,
    resolution = 256,
    scale = 50,
    blur = 8,
    highlightOpacity = 0.4,
  } = opts;

  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.style.position = 'absolute';
  svg.style.pointerEvents = 'none';
  svg.setAttribute('color-interpolation-filters', 'sRGB');

  const filterId = `liquid-glass-filter-${Math.random().toString(36).slice(2, 9)}`;
  const filter = document.createElementNS(svgNS, 'filter');
  filter.setAttribute('id', filterId);
  // 滤镜区域留出位移余量，避免边缘裁剪
  filter.setAttribute('x', '-20%');
  filter.setAttribute('y', '-20%');
  filter.setAttribute('width', '140%');
  filter.setAttribute('height', '140%');

  // 1. 磨砂模糊（液态玻璃 = 磨砂 + 折射）
  const feBlur = document.createElementNS(svgNS, 'feGaussianBlur');
  feBlur.setAttribute('in', 'SourceGraphic');
  feBlur.setAttribute('stdDeviation', String(blur));
  feBlur.setAttribute('result', 'blurred');

  // 2. 位移贴图（feImage 拉伸至滤镜区域，覆盖任意尺寸元素）
  const feDisplacementImage = document.createElementNS(svgNS, 'feImage');
  feDisplacementImage.setAttribute('href', displacementUrl);
  feDisplacementImage.setAttribute('x', '0%');
  feDisplacementImage.setAttribute('y', '0%');
  feDisplacementImage.setAttribute('width', '100%');
  feDisplacementImage.setAttribute('height', '100%');
  feDisplacementImage.setAttribute('preserveAspectRatio', 'none');
  feDisplacementImage.setAttribute('result', 'displacement_map');

  // 3. 高光贴图
  const feHighlightImage = document.createElementNS(svgNS, 'feImage');
  feHighlightImage.setAttribute('href', highlightUrl);
  feHighlightImage.setAttribute('x', '0%');
  feHighlightImage.setAttribute('y', '0%');
  feHighlightImage.setAttribute('width', '100%');
  feHighlightImage.setAttribute('height', '100%');
  feHighlightImage.setAttribute('preserveAspectRatio', 'none');
  feHighlightImage.setAttribute('result', 'highlight_map');

  // 4. 折射位移
  const feDisplacement = document.createElementNS(svgNS, 'feDisplacementMap');
  feDisplacement.setAttribute('in', 'blurred');
  feDisplacement.setAttribute('in2', 'displacement_map');
  feDisplacement.setAttribute('scale', String(scale));
  feDisplacement.setAttribute('xChannelSelector', 'R');
  feDisplacement.setAttribute('yChannelSelector', 'G');
  feDisplacement.setAttribute('result', 'refracted');

  // 5. 高光裁剪：用 feComponentTransfer 调整高光透明度
  const feHighlightOpacity = document.createElementNS(svgNS, 'feComponentTransfer');
  feHighlightOpacity.setAttribute('in', 'highlight_map');
  feHighlightOpacity.setAttribute('result', 'highlight_tuned');
  const feFuncA = document.createElementNS(svgNS, 'feFuncA');
  feFuncA.setAttribute('type', 'linear');
  feFuncA.setAttribute('slope', String(highlightOpacity * 2));
  feHighlightOpacity.appendChild(feFuncA);

  // 6. 叠加高光（screen 混合模式）
  const feBlend = document.createElementNS(svgNS, 'feBlend');
  feBlend.setAttribute('in', 'refracted');
  feBlend.setAttribute('in2', 'highlight_tuned');
  feBlend.setAttribute('mode', 'screen');

  filter.appendChild(feBlur);
  filter.appendChild(feDisplacementImage);
  filter.appendChild(feHighlightImage);
  filter.appendChild(feDisplacement);
  filter.appendChild(feHighlightOpacity);
  filter.appendChild(feBlend);
  svg.appendChild(filter);

  document.body.appendChild(svg);

  return {
    filterId,
    svgElement: svg,
    setScale: (nextScale: number) => {
      feDisplacement.setAttribute('scale', String(nextScale));
    },
    destroy: () => {
      svg.remove();
    },
  };
}

/* ------------------------------------------------------------------ *
 * 7. 能力检测
 * ------------------------------------------------------------------ */

/** 检测当前环境是否支持 canvas 2d + SVG filter（液态玻璃可用）。 */
export function isLiquidGlassSupported(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof document === 'undefined') return false;
  // canvas 2d 可用性
  const testCanvas = document.createElement('canvas');
  if (!testCanvas.getContext?.('2d')) return false;
  // toBlob 可用性（Safari 兼容前提）
  if (typeof testCanvas.toBlob !== 'function') return false;
  // SVG filter 可用性
  const svgNS = 'http://www.w3.org/2000/svg';
  const feDisplacement = document.createElementNS(svgNS, 'feDisplacementMap');
  if (typeof feDisplacement === 'undefined') return false;
  return true;
}

/** 用户是否偏好降低透明度（此时撤掉折射，换不透明面板）。 */
export function prefersReducedTransparency(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-transparency: reduce)').matches;
}

/** 用户是否偏好减少动效。 */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
