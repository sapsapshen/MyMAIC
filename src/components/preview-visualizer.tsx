'use client';

import clsx from 'clsx';
import { motion } from 'motion/react';
import type { CSSProperties } from 'react';
import type { GenerationStepId } from '@/lib/types';

interface PreviewVisualizerProps {
  stepId: GenerationStepId;
  label?: string;
  language?: 'zh-CN' | 'en-US' | 'es-ES';
}

const STEP_VISUAL_META: Record<GenerationStepId, {
  accent: string;
  accentSoft: string;
  hub: { 'zh-CN': string; 'en-US': string; 'es-ES': string };
  nodes: { 'zh-CN': [string, string, string]; 'en-US': [string, string, string]; 'es-ES': [string, string, string] };
}> = {
  'pdf-analysis': {
    accent: '#0f766e',
    accentSoft: 'rgba(15, 118, 110, 0.16)',
    hub: { 'zh-CN': '来源解析', 'en-US': 'Source Parse', 'es-ES': 'Analisis de Fuente' },
    nodes: {
      'zh-CN': ['PDF', '结构', '约束'],
      'en-US': ['PDF', 'Structure', 'Rules'],
      'es-ES': ['PDF', 'Estructura', 'Reglas'],
    },
  },
  'web-search': {
    accent: '#0a84ff',
    accentSoft: 'rgba(10, 132, 255, 0.16)',
    hub: { 'zh-CN': '资料检索', 'en-US': 'Research', 'es-ES': 'Investigacion' },
    nodes: {
      'zh-CN': ['网页', '案例', '视频'],
      'en-US': ['Web', 'Cases', 'Video'],
      'es-ES': ['Web', 'Casos', 'Video'],
    },
  },
  'agent-generation': {
    accent: '#c17d10',
    accentSoft: 'rgba(193, 125, 16, 0.16)',
    hub: { 'zh-CN': '角色组装', 'en-US': 'Agents', 'es-ES': 'Agentes' },
    nodes: {
      'zh-CN': ['教师', '助教', '学生'],
      'en-US': ['Teacher', 'TA', 'Student'],
      'es-ES': ['Docente', 'Asistente', 'Estudiante'],
    },
  },
  outline: {
    accent: '#4f46e5',
    accentSoft: 'rgba(79, 70, 229, 0.16)',
    hub: { 'zh-CN': '课程规划', 'en-US': 'Outline', 'es-ES': 'Esquema' },
    nodes: {
      'zh-CN': ['导入', '核心', '总结'],
      'en-US': ['Hook', 'Core', 'Wrap'],
      'es-ES': ['Inicio', 'Nucleo', 'Cierre'],
    },
  },
  'slide-content': {
    accent: '#0a84ff',
    accentSoft: 'rgba(10, 132, 255, 0.16)',
    hub: { 'zh-CN': '场景成型', 'en-US': 'Scene Draft', 'es-ES': 'Borrador de Escena' },
    nodes: {
      'zh-CN': ['版式', '媒体', '活动'],
      'en-US': ['Layout', 'Media', 'Activity'],
      'es-ES': ['Maquetacion', 'Medios', 'Actividad'],
    },
  },
  actions: {
    accent: '#138a4b',
    accentSoft: 'rgba(19, 138, 75, 0.16)',
    hub: { 'zh-CN': '动作编排', 'en-US': 'Actions', 'es-ES': 'Acciones' },
    nodes: {
      'zh-CN': ['讲解', '聚焦', '互动'],
      'en-US': ['Talk', 'Focus', 'Interact'],
      'es-ES': ['Explica', 'Enfoca', 'Interactua'],
    },
  },
};

const NODE_SLOTS = ['a', 'b', 'c'] as const;
const NODE_DELAYS = [0, 0.18, 0.36];
const PACKET_TRAVEL = [110, 122, 122];

export function PreviewVisualizer({ stepId, label, language = 'zh-CN' }: PreviewVisualizerProps) {
  const meta = STEP_VISUAL_META[stepId];
  const visualStyle = {
    '--visualizer-accent': meta.accent,
    '--visualizer-accent-soft': meta.accentSoft,
  } as CSSProperties;

  return (
    <div className={clsx('preview-visualizer', `preview-visualizer--${stepId}`)} style={visualStyle}>
      <div className="preview-visualizer__halo" />

      {NODE_SLOTS.map((slot, index) => (
        <div
          key={`connection-${slot}`}
          className={clsx('preview-visualizer__connection', `preview-visualizer__connection--${slot}`)}
          aria-hidden="true"
        >
          <span className="preview-visualizer__beam" />
          <motion.span
            className="preview-visualizer__packet"
            animate={{ x: [0, PACKET_TRAVEL[index], 0], opacity: [0, 1, 0] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut', delay: NODE_DELAYS[index] }}
          />
        </div>
      ))}

      {NODE_SLOTS.map((slot, index) => (
        <motion.div
          key={`node-${slot}`}
          className={clsx('preview-visualizer__node', `preview-visualizer__node--${slot}`)}
          animate={{ y: [0, -6, 0], scale: [1, 1.03, 1] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut', delay: NODE_DELAYS[index] }}
        >
          <span className="preview-visualizer__node-pulse" />
          <span className="preview-visualizer__node-text">{meta.nodes[language][index]}</span>
        </motion.div>
      ))}

      <motion.div
        className="preview-visualizer__core"
        animate={{ scale: [1, 1.02, 1], boxShadow: ['0 0 0 rgba(0,0,0,0)', '0 10px 24px rgba(15, 23, 42, 0.06)', '0 0 0 rgba(0,0,0,0)'] }}
        transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
      >
        <span className="preview-visualizer__core-dot" />
        <div className="preview-visualizer__core-copy">
          <span className="preview-visualizer__core-kicker">MAIC</span>
          <strong>{meta.hub[language]}</strong>
        </div>
      </motion.div>

      <div className="preview-visualizer__ring preview-visualizer__ring--one" />
      <div className="preview-visualizer__ring preview-visualizer__ring--two" />
      <div className="preview-visualizer__label">{label || stepId.replace('-', ' ')}</div>
    </div>
  );
}