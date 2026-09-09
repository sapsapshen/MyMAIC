'use client';

import type { UiLanguage } from '@/lib/hooks/use-ui-preferences';

export type GuideNode = {
  id: string;
  index: string;
  tag: string;
  title: string;
  detail: string;
  href: string;
  destination: string;
  accent: string;
  glow: string;
};

export type GuideCopy = {
  eyebrow: string;
  boardTitle: string;
  boardBody: string;
  hoverHint: string;
  legendCore: string;
  legendBranch: string;
  legendHover: string;
  detailLabel: string;
  jumpLabel: string;
  rails: {
    core: {
      label: string;
      subtitle: string;
      nodes: GuideNode[];
    };
    branch: {
      label: string;
      subtitle: string;
      nodes: GuideNode[];
    };
  };
};

export function getGuideCopy(language: UiLanguage): GuideCopy {
  if (language === 'zh-CN') {
    return {
      eyebrow: '引导页',
      boardTitle: 'Transit Board',
      boardBody: '像调度台一样看完整路径：先走主线，再按需切到支线工位。',
      hoverHint: '将鼠标移到节点上查看说明，点击直接进入真实模块。',
      legendCore: '核心主线',
      legendBranch: '补充支线',
      legendHover: '悬停显示说明',
      detailLabel: '节点说明',
      jumpLabel: '落点',
      rails: {
        core: {
          label: '主线流程',
          subtitle: '身份 -> 目标 -> 预览 -> 工作台',
          nodes: [
            { id: 'auth', index: '01', tag: '账号', title: '登录', detail: '先确认身份，后续工作台、订阅和课堂状态都复用这套账号。', href: '/auth?redirect=%2Fmentor&focus=auth-email', destination: '登录邮箱输入框', accent: '#e67b2f', glow: 'rgba(230,123,47,0.28)' },
            { id: 'brief', index: '02', tag: '需求', title: '写目标', detail: '在创作页需求框中写清学习对象、目标和预期产出。', href: '/practice?focus=requirement-composer-input', destination: '创作页需求输入框', accent: '#18936d', glow: 'rgba(24,147,109,0.24)' },
            { id: 'preview', index: '03', tag: '预览', title: '看结构', detail: '目标写清后直接进入预览入口，确认节奏、章节和素材方向。', href: '/practice?focus=home-preview-launch', destination: '创作页预览按钮', accent: '#3e7bff', glow: 'rgba(62,123,255,0.24)' },
            { id: 'mentor', index: '04', tag: '工作台', title: '继续辅导', detail: '在工作台输入区继续追问、改写需求或推进课堂交付。', href: '/mentor?focus=tutor-message-input', destination: '工作台输入框', accent: '#8a58ff', glow: 'rgba(138,88,255,0.28)' },
          ],
        },
        branch: {
          label: '补充支线',
          subtitle: '素材、探索、订阅、主题按需进入',
          nodes: [
            { id: 'explore', index: '05', tag: '探索', title: '做议题探索', detail: '先制造认知冲突或澄清议题时，跳到探索页主操作区。', href: '/explore?focus=explore-workbench', destination: '探索页主操作区', accent: '#0f9ea6', glow: 'rgba(15,158,166,0.26)' },
            { id: 'pricing', index: '06', tag: '订阅', title: '开通能力', detail: '需要解锁工作台或交付能力时，直接进入订阅方案区。', href: '/pricing?focus=pricing-plans', destination: '订阅方案区', accent: '#b5852e', glow: 'rgba(181,133,46,0.25)' },
            { id: 'theme', index: '07', tag: '主题', title: '改阅读面', detail: '需要调整风格或可读性时，直接进入主题网格。', href: '/settings?focus=theme-grid', destination: '主题选择区', accent: '#6278ff', glow: 'rgba(98,120,255,0.24)' },
          ],
        },
      },
    };
  }

  if (language === 'es-ES') {
    return {
      eyebrow: 'Guia',
      boardTitle: 'Transit Board',
      boardBody: 'Mira la ruta completa como una mesa de control: primero la linea principal, luego los puestos laterales cuando hagan falta.',
      hoverHint: 'Pasa el cursor sobre un nodo para ver el detalle y haz clic para saltar al modulo real.',
      legendCore: 'Ruta principal',
      legendBranch: 'Rutas laterales',
      legendHover: 'Detalle por hover',
      detailLabel: 'Detalle',
      jumpLabel: 'Destino',
      rails: {
        core: {
          label: 'Ruta principal',
          subtitle: 'Identidad -> objetivo -> vista previa -> workspace',
          nodes: [
            { id: 'auth', index: '01', tag: 'Cuenta', title: 'Entrar', detail: 'Confirma identidad para reutilizar cuenta, suscripcion y estado del aula.', href: '/auth?redirect=%2Fmentor&focus=auth-email', destination: 'Correo de acceso', accent: '#e67b2f', glow: 'rgba(230,123,47,0.28)' },
            { id: 'brief', index: '02', tag: 'Objetivo', title: 'Escribir meta', detail: 'Resume alumno, meta y resultado esperado en el cuadro de requisitos.', href: '/practice?focus=requirement-composer-input', destination: 'Cuadro de requisitos', accent: '#18936d', glow: 'rgba(24,147,109,0.24)' },
            { id: 'preview', index: '03', tag: 'Preview', title: 'Revisar estructura', detail: 'Cuando el objetivo este claro, entra a la vista previa para validar el esquema.', href: '/practice?focus=home-preview-launch', destination: 'Boton de vista previa', accent: '#3e7bff', glow: 'rgba(62,123,255,0.24)' },
            { id: 'mentor', index: '04', tag: 'Workspace', title: 'Seguir en Mentor', detail: 'Continua preguntas, ajustes o seguimiento desde el input del workspace.', href: '/mentor?focus=tutor-message-input', destination: 'Input del workspace', accent: '#8a58ff', glow: 'rgba(138,88,255,0.28)' },
          ],
        },
        branch: {
          label: 'Rutas laterales',
          subtitle: 'Video, exploracion, acceso y tema bajo demanda',
          nodes: [
            { id: 'explore', index: '05', tag: 'Explorar', title: 'Abrir conflicto', detail: 'Entra al area de exploracion para provocar conflicto cognitivo antes del aula.', href: '/explore?focus=explore-workbench', destination: 'Workbench de exploracion', accent: '#0f9ea6', glow: 'rgba(15,158,166,0.26)' },
            { id: 'pricing', index: '06', tag: 'Plan', title: 'Desbloquear', detail: 'Si la capacidad bloquea el flujo, salta directo al bloque de planes.', href: '/pricing?focus=pricing-plans', destination: 'Bloque de planes', accent: '#b5852e', glow: 'rgba(181,133,46,0.25)' },
            { id: 'theme', index: '07', tag: 'Tema', title: 'Ajustar lectura', detail: 'Cambia atmosfera y legibilidad desde la cuadrícula de temas.', href: '/settings?focus=theme-grid', destination: 'Cuadricula de temas', accent: '#6278ff', glow: 'rgba(98,120,255,0.24)' },
          ],
        },
      },
    };
  }

  return {
    eyebrow: 'Guide',
    boardTitle: 'Transit Board',
    boardBody: 'Read the platform like a control board: follow the core rail first, then branch only when you need extra capability.',
    hoverHint: 'Hover a node for detail, then click to jump into the real surface.',
    legendCore: 'Core rail',
    legendBranch: 'Branch rail',
    legendHover: 'Hover for detail',
    detailLabel: 'Node note',
    jumpLabel: 'Landing point',
    rails: {
      core: {
        label: 'Core rail',
        subtitle: 'Identity -> brief -> preview -> workspace',
        nodes: [
          { id: 'auth', index: '01', tag: 'Account', title: 'Sign in', detail: 'Lock identity first so workspace, subscription, and classroom state stay connected.', href: '/auth?redirect=%2Fmentor&focus=auth-email', destination: 'Auth email field', accent: '#e67b2f', glow: 'rgba(230,123,47,0.28)' },
          { id: 'brief', index: '02', tag: 'Brief', title: 'Write the goal', detail: 'State learner, objective, and outcome in the practice requirement box.', href: '/practice?focus=requirement-composer-input', destination: 'Practice requirement box', accent: '#18936d', glow: 'rgba(24,147,109,0.24)' },
          { id: 'preview', index: '03', tag: 'Preview', title: 'Review structure', detail: 'Use preview to validate pacing, section order, and material direction before launch.', href: '/practice?focus=home-preview-launch', destination: 'Practice preview button', accent: '#3e7bff', glow: 'rgba(62,123,255,0.24)' },
          { id: 'mentor', index: '04', tag: 'Workspace', title: 'Continue in Mentor', detail: 'Push follow-up questions, rewrites, or delivery steps through the workspace composer.', href: '/mentor?focus=tutor-message-input', destination: 'Workspace composer', accent: '#8a58ff', glow: 'rgba(138,88,255,0.28)' },
        ],
      },
      branch: {
        label: 'Branch rail',
        subtitle: 'Media, exploration, access, and readability on demand',
        nodes: [
          { id: 'explore', index: '05', tag: 'Explore', title: 'Open a conflict', detail: 'Start in Explore when the user needs productive tension or topic framing first.', href: '/explore?focus=explore-workbench', destination: 'Explore workbench', accent: '#0f9ea6', glow: 'rgba(15,158,166,0.26)' },
          { id: 'pricing', index: '06', tag: 'Access', title: 'Unlock capability', detail: 'Go to plans only when entitlement becomes the blocker in the product path.', href: '/pricing?focus=pricing-plans', destination: 'Pricing plan block', accent: '#b5852e', glow: 'rgba(181,133,46,0.25)' },
          { id: 'theme', index: '07', tag: 'Theme', title: 'Tune readability', detail: 'Adjust the reading surface and atmosphere from the theme grid when needed.', href: '/settings?focus=theme-grid', destination: 'Theme grid', accent: '#6278ff', glow: 'rgba(98,120,255,0.24)' },
        ],
      },
    },
  };
}

export function shouldShowGlobalRouteGuide(pathname: string): boolean {
  return !pathname.startsWith('/api');
}

function getGuideNodeByRoute(pathname: string, focus: string | null): string | null {
  if (focus === 'requirement-composer-input') {
    return 'brief';
  }

  if (focus === 'home-preview-launch') {
    return 'preview';
  }

  if (focus === 'tutor-message-input') {
    return 'mentor';
  }

  if (focus === 'explore-workbench') {
    return 'explore';
  }

  if (focus === 'pricing-plans') {
    return 'pricing';
  }

  if (focus === 'theme-grid') {
    return 'theme';
  }

  if (pathname === '/') {
    return 'brief';
  }

  if (pathname.startsWith('/mentor')) {
    return 'mentor';
  }

  if (pathname.startsWith('/pptx-preview') || pathname.startsWith('/generation-preview')) {
    return 'preview';
  }

  if (pathname.startsWith('/tutor')) {
    return 'mentor';
  }

  if (pathname.startsWith('/explore')) {
    return 'explore';
  }

  if (pathname.startsWith('/pricing')) {
    return 'pricing';
  }

  if (pathname.startsWith('/settings')) {
    return 'theme';
  }

  return null;
}

function parseRedirectTarget(redirect: string): { pathname: string; focus: string | null } {
  try {
    const normalized = redirect.startsWith('/') ? new URL(redirect, 'https://mymaic.local') : new URL(redirect);
    return {
      pathname: normalized.pathname,
      focus: normalized.searchParams.get('focus'),
    };
  } catch {
    const [pathname] = redirect.split('?');
    return {
      pathname: pathname || redirect,
      focus: null,
    };
  }
}

export function getActiveGuideNodeId(pathname: string, focus: string | null, redirect?: string | null): string | null {
  if (pathname.startsWith('/auth')) {
    const normalizedFocus = String(focus || '').trim();
    if (normalizedFocus === 'auth-email' || normalizedFocus.startsWith('auth-')) {
      return 'auth';
    }

    const redirectValue = String(redirect || '').trim();
    if (redirectValue) {
      const redirectTarget = parseRedirectTarget(redirectValue);
      const redirectNode = getGuideNodeByRoute(redirectTarget.pathname, redirectTarget.focus);
      if (redirectNode && redirectNode !== 'auth') {
        return redirectNode;
      }
    }
    return 'auth';
  }

  return getGuideNodeByRoute(pathname, focus);
}
