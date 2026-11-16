'use client';

import type { UiLanguage } from '@/lib/hooks/use-ui-preferences';

/**
 * Copy that belongs to the island itself.
 *
 * Task status lines are NOT here: every activity mirrors a status string the page already
 * localizes, so a task's wording stays in one place. These are the pill's own short verbs and
 * outcomes, kept to what fits beside a 22 pt ring inside a 94 pt pill.
 */
export interface IslandCopy {
  uploadTitle: string;
  uploadPill: string;
  uploadDone: string;
  uploadFailed: string;
  uploadDetail: string;
  generationTitle: string;
  generationFailed: string;
  videoTitle: string;
  videoDone: string;
  videoFailed: string;
  pptTitle: string;
  pptDone: string;
  pptFailed: string;
  paymentTitle: string;
  paymentPill: string;
  paymentPaid: string;
  paymentRejected: string;
  paymentHint: string;
  paymentPaidHint: string;
}

const COPY: Record<UiLanguage, IslandCopy> = {
  'zh-CN': {
    uploadTitle: '资料上传',
    uploadPill: '上传中',
    uploadDone: '上传完成',
    uploadFailed: '上传失败',
    uploadDetail: '正在上传资料，请稍候。',
    generationTitle: '课堂生成',
    generationFailed: '生成失败',
    videoTitle: '视频渲染',
    videoDone: '视频已就绪',
    videoFailed: '视频渲染失败',
    pptTitle: '课件生成',
    pptDone: '课件已就绪',
    pptFailed: '课件生成失败',
    paymentTitle: '支付确认',
    paymentPill: '等待支付',
    paymentPaid: '支付已确认',
    paymentRejected: '支付未完成',
    paymentHint: '付款后自动开通权益，无需刷新页面。',
    paymentPaidHint: '权益已开通，可以开始生成课堂。',
  },
  'en-US': {
    uploadTitle: 'Source upload',
    uploadPill: 'Uploading',
    uploadDone: 'Uploaded',
    uploadFailed: 'Upload failed',
    uploadDetail: 'Uploading your source file.',
    generationTitle: 'Classroom build',
    generationFailed: 'Build failed',
    videoTitle: 'Video render',
    videoDone: 'Video ready',
    videoFailed: 'Render failed',
    pptTitle: 'Slide deck build',
    pptDone: 'Deck ready',
    pptFailed: 'Deck failed',
    paymentTitle: 'Payment',
    paymentPill: 'Awaiting pay',
    paymentPaid: 'Payment confirmed',
    paymentRejected: 'Payment not completed',
    paymentHint: 'Access unlocks on its own once you pay — no refresh needed.',
    paymentPaidHint: 'Your plan is active. Start a classroom whenever you like.',
  },
  'es-ES': {
    uploadTitle: 'Subida de material',
    uploadPill: 'Subiendo',
    uploadDone: 'Subido',
    uploadFailed: 'Error al subir',
    uploadDetail: 'Subiendo tu archivo de referencia.',
    generationTitle: 'Aula en construcción',
    generationFailed: 'Error al generar',
    videoTitle: 'Render de video',
    videoDone: 'Video listo',
    videoFailed: 'Error de render',
    pptTitle: 'Generación de diapositivas',
    pptDone: 'Deck listo',
    pptFailed: 'Error de deck',
    paymentTitle: 'Pago',
    paymentPill: 'Esperando pago',
    paymentPaid: 'Pago confirmado',
    paymentRejected: 'Pago no completado',
    paymentHint: 'El acceso se activa solo al pagar, sin recargar la página.',
    paymentPaidHint: 'Tu plan está activo. Puedes crear un aula cuando quieras.',
  },
};

export const getIslandCopy = (language: UiLanguage): IslandCopy => COPY[language];

/** mm:ss for the island's expanded view, where there is room for the exact wait. */
export const formatClock = (seconds: number): string => {
  const safe = Math.max(0, Math.floor(seconds));
  const mm = Math.floor(safe / 60);
  const ss = safe % 60;
  return `${mm}:${ss.toString().padStart(2, '0')}`;
};

/**
 * Three characters at most, for the pill. In a two-activity split the detached capsule is a fixed
 * 62 pt whatever it carries, and a 22 pt ring plus "0:04" is already wider than what is left.
 */
export const formatShortClock = (seconds: number): string => {
  const safe = Math.max(0, Math.floor(seconds));
  return safe < 60 ? `${safe}s` : `${Math.floor(safe / 60)}m`;
};
