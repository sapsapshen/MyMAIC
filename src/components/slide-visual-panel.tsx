import type { SlideVisual } from '@/lib/types';

const CHART_COLORS = ['#2563eb', '#0ea5e9', '#14b8a6'];
const CHART_WIDTH = 560;
const CHART_HEIGHT = 238;
const CHART_PADDING = { top: 18, right: 22, bottom: 42, left: 40 };

interface SlideVisualPanelProps {
  visual?: SlideVisual;
  language?: 'zh-CN' | 'en-US' | 'es-ES';
  className?: string;
}

function labels(language: 'zh-CN' | 'en-US' | 'es-ES' = 'zh-CN') {
  if (language === 'zh-CN') {
    return {
      title: '本页视觉',
      chart: '图表',
      table: '表格',
      diagram: '图示',
      line: '折线图',
      bar: '柱状图',
      pie: '饼图',
      categories: '类别',
      series: '系列',
    };
  }
  if (language === 'es-ES') {
    return {
      title: 'Visual',
      chart: 'Grafico',
      table: 'Tabla',
      diagram: 'Diagrama',
      line: 'Grafico de lineas',
      bar: 'Grafico de barras',
      pie: 'Grafico circular',
      categories: 'Categorias',
      series: 'Series',
    };
  }
  return {
    title: 'Slide visual',
    chart: 'Chart',
    table: 'Table',
    diagram: 'Diagram',
    line: 'Line chart',
    bar: 'Bar chart',
    pie: 'Pie chart',
    categories: 'Categories',
    series: 'Series',
  };
}

function chartTypeLabel(
  chartType: Extract<SlideVisual, { type: 'chart' }>['chartType'],
  text: ReturnType<typeof labels>,
) {
  return text[chartType];
}

function formatCategory(category: string) {
  return category.length > 10 ? `${category.slice(0, 9)}…` : category;
}

function chartValues(visual: Extract<SlideVisual, { type: 'chart' }>) {
  return visual.series.flatMap((series) => series.values).filter((value) => Number.isFinite(value));
}

function chartBounds(visual: Extract<SlideVisual, { type: 'chart' }>) {
  const values = chartValues(visual);
  const rawMin = Math.min(0, ...values);
  const rawMax = Math.max(0, ...values);
  const padding = Math.max((rawMax - rawMin) * 0.12, 1);
  return {
    min: rawMin < 0 ? rawMin - padding : 0,
    max: rawMax + padding,
  };
}

function buildLinePoints(
  values: number[],
  categoryCount: number,
  bounds: { min: number; max: number },
) {
  const plotWidth = CHART_WIDTH - CHART_PADDING.left - CHART_PADDING.right;
  const plotHeight = CHART_HEIGHT - CHART_PADDING.top - CHART_PADDING.bottom;
  const denominator = Math.max(bounds.max - bounds.min, 1);

  return Array.from({ length: categoryCount }, (_, index) => {
    const value = Number.isFinite(values[index]) ? values[index] : 0;
    const x = CHART_PADDING.left + (categoryCount <= 1 ? plotWidth / 2 : (index / (categoryCount - 1)) * plotWidth);
    const y = CHART_PADDING.top + (1 - (value - bounds.min) / denominator) * plotHeight;
    return { x, y };
  });
}

function pieSlicePath(startAngle: number, endAngle: number, radius: number) {
  const center = 50;
  const point = (angle: number) => ({
    x: center + radius * Math.cos(angle),
    y: center + radius * Math.sin(angle),
  });
  const start = point(startAngle);
  const end = point(endAngle);
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
  return `M ${center} ${center} L ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x} ${end.y} Z`;
}

function ChartGraphic({ visual }: { visual: Extract<SlideVisual, { type: 'chart' }> }) {
  const categories = visual.categories.slice(0, 6);
  const bounds = chartBounds(visual);
  const plotWidth = CHART_WIDTH - CHART_PADDING.left - CHART_PADDING.right;
  const plotHeight = CHART_HEIGHT - CHART_PADDING.top - CHART_PADDING.bottom;

  if (visual.chartType === 'pie') {
    const source = visual.series[0];
    const values = categories.map((_, index) => Math.max(0, source?.values[index] || 0));
    const total = values.reduce((sum, value) => sum + value, 0) || 1;
    let cursor = -Math.PI / 2;

    return (
      <div className="slide-visual-panel__chart slide-visual-panel__chart--pie">
        <svg viewBox="0 0 100 100" role="img" aria-label={visual.title || 'Pie chart'}>
          {values.map((value, index) => {
            const next = cursor + (value / total) * Math.PI * 2;
            const path = values.length === 1
              ? 'M 50 50 m -39 0 a 39 39 0 1 0 78 0 a 39 39 0 1 0 -78 0'
              : pieSlicePath(cursor, next, 39);
            cursor = next;
            return <path key={`${categories[index]}-${index}`} d={path} fill={CHART_COLORS[index % CHART_COLORS.length]} stroke="#fff" strokeWidth="1.2" />;
          })}
        </svg>
        <div className="slide-visual-panel__legend" aria-label="chart legend">
          {categories.map((category, index) => (
            <span key={`${category}-${index}`}>
              <i style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }} />
              {formatCategory(category)}
            </span>
          ))}
        </div>
      </div>
    );
  }

  const yTicks = Array.from({ length: 4 }, (_, index) => CHART_PADDING.top + (index / 3) * plotHeight);
  const xFor = (index: number) => CHART_PADDING.left + (categories.length <= 1 ? plotWidth / 2 : (index / (categories.length - 1)) * plotWidth);

  return (
    <div className="slide-visual-panel__chart">
      <svg viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} role="img" aria-label={visual.title || 'Chart'} preserveAspectRatio="none">
        {yTicks.map((y, index) => (
          <line key={`grid-${index}`} x1={CHART_PADDING.left} x2={CHART_WIDTH - CHART_PADDING.right} y1={y} y2={y} className="slide-visual-panel__chart-grid" />
        ))}
        <line x1={CHART_PADDING.left} x2={CHART_PADDING.left} y1={CHART_PADDING.top} y2={CHART_HEIGHT - CHART_PADDING.bottom} className="slide-visual-panel__chart-axis" />
        <line x1={CHART_PADDING.left} x2={CHART_WIDTH - CHART_PADDING.right} y1={CHART_HEIGHT - CHART_PADDING.bottom} y2={CHART_HEIGHT - CHART_PADDING.bottom} className="slide-visual-panel__chart-axis" />
        {visual.chartType === 'line'
          ? visual.series.map((series, seriesIndex) => {
              const points = buildLinePoints(series.values, categories.length, bounds);
              return (
                <g key={series.name}>
                  <polyline points={points.map((point) => `${point.x},${point.y}`).join(' ')} fill="none" stroke={CHART_COLORS[seriesIndex % CHART_COLORS.length]} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                  {points.map((point, pointIndex) => <circle key={`${series.name}-${pointIndex}`} cx={point.x} cy={point.y} r="4" fill="#fff" stroke={CHART_COLORS[seriesIndex % CHART_COLORS.length]} strokeWidth="2.5" />)}
                </g>
              );
            })
          : categories.map((category, categoryIndex) => {
              const groupWidth = plotWidth / Math.max(categories.length, 1);
              const barGap = 5;
              const barWidth = Math.max(8, Math.min(36, (groupWidth - barGap * (visual.series.length + 1)) / Math.max(visual.series.length, 1)));
              const groupStart = xFor(categoryIndex) - (visual.series.length * barWidth + Math.max(visual.series.length - 1, 0) * barGap) / 2;
              return visual.series.map((series, seriesIndex) => {
                const value = Number.isFinite(series.values[categoryIndex]) ? series.values[categoryIndex] : 0;
                const baseline = CHART_PADDING.top + (1 - (0 - bounds.min) / Math.max(bounds.max - bounds.min, 1)) * plotHeight;
                const valueY = CHART_PADDING.top + (1 - (value - bounds.min) / Math.max(bounds.max - bounds.min, 1)) * plotHeight;
                return <rect key={`${category}-${series.name}`} x={groupStart + seriesIndex * (barWidth + barGap)} y={Math.min(baseline, valueY)} width={barWidth} height={Math.max(2, Math.abs(baseline - valueY))} rx="3" fill={CHART_COLORS[seriesIndex % CHART_COLORS.length]} />;
              });
            })}
        {categories.map((category, index) => (
          <text key={`${category}-${index}`} x={xFor(index)} y={CHART_HEIGHT - 14} textAnchor="middle" className="slide-visual-panel__chart-label">{formatCategory(category)}</text>
        ))}
      </svg>
      <div className="slide-visual-panel__legend" aria-label="chart legend">
        {visual.series.map((series, index) => (
          <span key={series.name}>
            <i style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }} />
            {series.name}
          </span>
        ))}
      </div>
    </div>
  );
}

export function SlideVisualPanel({
  visual,
  language = 'zh-CN',
  className,
}: SlideVisualPanelProps) {
  const text = labels(language);

  if (!visual || visual.type === 'none') {
    return null;
  }

  if (visual.type === 'chart') {
    return (
      <aside className={`slide-visual-panel slide-visual-panel--chart ${className ?? ''}`.trim()}>
        <span className="eyebrow">{text.chart} · {chartTypeLabel(visual.chartType, text)}</span>
        {visual.title ? <strong>{visual.title}</strong> : null}
        <ChartGraphic visual={visual} />
      </aside>
    );
  }

  if (visual.type === 'table') {
    return (
      <aside className={`slide-visual-panel slide-visual-panel--table ${className ?? ''}`.trim()}>
        <span className="eyebrow">{text.table}</span>
        {visual.title ? <strong>{visual.title}</strong> : null}
        <div className="slide-visual-panel__table-wrap">
          <table>
            <thead>
              <tr>
                {visual.headers.map((header) => (
                  <th key={header}>{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visual.rows.map((row, rowIndex) => (
                <tr key={`visual-row-${rowIndex}`}>
                  {row.map((cell, cellIndex) => (
                    <td key={`visual-cell-${rowIndex}-${cellIndex}`}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </aside>
    );
  }

  return (
    <aside className={`slide-visual-panel slide-visual-panel--diagram ${className ?? ''}`.trim()}>
      <span className="eyebrow">{text.diagram} · {visual.variant}</span>
      {visual.title ? <strong>{visual.title}</strong> : null}
      <ol>
        {visual.items.map((item) => (
          <li key={item.label}>
            <b>{item.label}</b>
            {item.detail ? <span>{item.detail}</span> : null}
          </li>
        ))}
      </ol>
    </aside>
  );
}
