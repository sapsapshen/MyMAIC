/**
 * Chart Generator — Phase 4
 *
 * Extracts data from scene content and generates Chart.js-compatible
 * configuration objects. No rendering here — just structured configs.
 */

export interface ChartDataset {
  label: string;
  data: number[];
  backgroundColor?: string | string[];
  borderColor?: string | string[];
  borderWidth?: number;
  fill?: boolean;
  tension?: number;
}

export interface ChartConfig {
  type: 'bar' | 'line' | 'pie' | 'doughnut' | 'radar';
  title: string;
  labels: string[];
  datasets: ChartDataset[];
  options?: Record<string, unknown>;
}

/** Localized chart titles keyed by language. */
const CHART_TITLES: Record<string, { percent: string; numeric: string; trend: string; overview: string }> = {
  'zh-CN': { percent: '百分比分布', numeric: '数值分布', trend: '趋势变化', overview: '数据概览' },
  'en': { percent: 'Percentage Distribution', numeric: 'Value Distribution', trend: 'Trend', overview: 'Data Overview' },
};

function getTitles(lang: string) {
  return CHART_TITLES[lang] ?? CHART_TITLES['en'] ?? CHART_TITLES['zh-CN'];
}

/**
 * Heuristic data extraction from scene text.
 * Looks for patterns like:
 * - "A: 30%, B: 40%, C: 30%"
 * - "2019: 100, 2020: 150, 2021: 200"
 * - Bullet lists with numeric values
 */
export function extractChartDataFromText(text: string, lang: string = 'zh-CN'): ChartConfig | null {
  const titles = getTitles(lang);
  const normalized = text.replace(/[\u2013\u2014]/g, '-'); // em-dash to hyphen

  // Pattern: Label: Value (comma or newline separated)
  const kvPattern = /([^:\n]{2,30})[:：]\s*([\d,.]+)\s*(%?)/g;
  const kvMatches = Array.from(normalized.matchAll(kvPattern));

  if (kvMatches.length >= 3) {
    const labels: string[] = [];
    const data: number[] = [];
    let isPercentage = false;

    for (const m of kvMatches.slice(0, 12)) {
      const label = m[1].trim();
      const rawValue = m[2].replace(/,/g, '');
      const value = parseFloat(rawValue);
      if (!Number.isNaN(value) && label.length > 0) {
        labels.push(label);
        data.push(value);
        if (m[3] === '%') isPercentage = true;
      }
    }

    if (labels.length >= 3) {
      return buildBarChart(labels, data, isPercentage ? titles.percent : titles.numeric);
    }
  }

  // Pattern: Year/Date range → line chart
  // Non-capturing group for century prefix; full 4-digit year in group 1, value in group 2
  const yearPattern = /((?:19|20)\d{2})\s*[:：-]?\s*([\d,.]+)/g;
  const yearMatches = Array.from(normalized.matchAll(yearPattern));
  if (yearMatches.length >= 3) {
    const labels: string[] = [];
    const data: number[] = [];
    for (const m of yearMatches) {
      labels.push(m[1]); // full 4-digit year, e.g. "2020"
      data.push(parseFloat(m[2].replace(/,/g, '')));
    }
    return buildLineChart(labels, data, titles.trend);
  }

  // Pattern: bullet list with numbers
  const bulletPattern = /[\-\*•]\s*([^\n]{2,40})\D+([\d,.]+)\b/g;
  const bulletMatches = Array.from(normalized.matchAll(bulletPattern));
  if (bulletMatches.length >= 3) {
    const labels: string[] = [];
    const data: number[] = [];
    for (const m of bulletMatches.slice(0, 10)) {
      labels.push(m[1].trim());
      data.push(parseFloat(m[2].replace(/,/g, '')));
    }
    return buildBarChart(labels, data, titles.overview);
  }

  return null;
}

function buildBarChart(labels: string[], data: number[], title: string): ChartConfig {
  const palette = ['#4966ff', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4'];
  return {
    type: 'bar',
    title,
    labels,
    datasets: [
      {
        label: title,
        data,
        backgroundColor: labels.map((_, i) => palette[i % palette.length]),
        borderWidth: 0,
      },
    ],
    options: {
      responsive: true,
      plugins: {
        legend: { display: false },
      },
    },
  };
}

function buildLineChart(labels: string[], data: number[], title: string): ChartConfig {
  return {
    type: 'line',
    title,
    labels,
    datasets: [
      {
        label: title,
        data,
        borderColor: '#4966ff',
        backgroundColor: 'rgba(73, 102, 255, 0.1)',
        borderWidth: 2,
        fill: true,
        tension: 0.3,
      },
    ],
    options: {
      responsive: true,
      elements: { point: { radius: 4 } },
    },
  };
}

/**
 * Build a pie/doughnut chart when values sum to a meaningful total.
 */
export function buildPieChart(labels: string[], data: number[], title: string): ChartConfig {
  const palette = ['#4966ff', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16'];
  return {
    type: 'doughnut',
    title,
    labels,
    datasets: [
      {
        label: title,
        data,
        backgroundColor: labels.map((_, i) => palette[i % palette.length]),
        borderWidth: 1,
      },
    ],
    options: {
      responsive: true,
      cutout: '60%',
    },
  };
}

/**
 * Generate a chart config from scene content (title + beats).
 */
export function generateChartFromSceneContent(title: string, beats: string[]): ChartConfig | null {
  const combined = [title, ...beats].join('\n');
  return extractChartDataFromText(combined);
}

/**
 * Serialize ChartConfig to a JSON string safe for embedding in prompts or HTML.
 */
export function serializeChartConfig(config: ChartConfig): string {
  return JSON.stringify(config, null, 2);
}
