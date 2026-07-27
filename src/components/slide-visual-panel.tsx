import type { SlideVisual } from '@/lib/types';

interface SlideVisualPanelProps {
  visual?: SlideVisual;
  visualDirection?: string;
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
      none: '画面建议',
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
      none: 'Direccion visual',
      categories: 'Categorias',
      series: 'Series',
    };
  }
  return {
    title: 'Slide visual',
    chart: 'Chart',
    table: 'Table',
    diagram: 'Diagram',
    none: 'Visual direction',
    categories: 'Categories',
    series: 'Series',
  };
}

export function SlideVisualPanel({
  visual,
  visualDirection,
  language = 'zh-CN',
  className,
}: SlideVisualPanelProps) {
  const text = labels(language);

  if (!visual || visual.type === 'none') {
    if (!visualDirection) return null;
    return (
      <aside className={`slide-visual-panel ${className ?? ''}`.trim()}>
        <span className="eyebrow">{text.none}</span>
        <p>{visualDirection}</p>
      </aside>
    );
  }

  if (visual.type === 'chart') {
    return (
      <aside className={`slide-visual-panel slide-visual-panel--chart ${className ?? ''}`.trim()}>
        <span className="eyebrow">{text.chart} · {visual.chartType}</span>
        {visual.title ? <strong>{visual.title}</strong> : null}
        <p>{text.categories}: {visual.categories.join(' / ')}</p>
        <ul>
          {visual.series.map((entry) => (
            <li key={entry.name}>
              {entry.name}: {entry.values.join(', ')}
            </li>
          ))}
        </ul>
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
