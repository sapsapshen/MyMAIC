'use client';

/**
 * useCompanion — 学习伴侣的数据层。
 *
 * 三件事：
 *   1. 上报 presence（路由 / 可见性 / 语言），让服务端知道"用户访问时间"
 *   2. 订阅 SSE 拿实时状态与日志；SSE 不可用时降级为 30s 轮询
 *   3. 暴露静音开关与"给我建议"动作
 *
 * 语言：页面语言只存在于浏览器，而提示文案由服务端生成，所以每一条伴侣
 * 请求都带上 `?language=`；语言一变就重连 SSE 并立即补一次 presence，
 * 否则服务端仍会按会话里的旧语言生成提示文案。
 *
 * 静音只影响前端是否显示气泡，不停止服务端记录（日志连续性必须保留）。
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { UiLanguage } from '@/lib/i18n';
import { companionLanguageQuery } from '@/lib/companion/language';
import type { CompanionEvent, LearningState } from '@/lib/companion/types';

const PRESENCE_INTERVAL_MS = 20_000;
const POLL_INTERVAL_MS = 30_000;
const SSE_RETRY_MS = 10_000;
const MUTE_KEY = 'mymaic:companion-muted';
const LOG_BUFFER = 14;

export interface CompanionEvolutionInfo {
  agentId: string;
  version: number;
  bestMean: number;
  rounds: number;
  agentHash: string;
}

export interface UseCompanionResult {
  state: LearningState | null;
  logs: CompanionEvent[];
  evolution: CompanionEvolutionInfo | null;
  connected: boolean;
  authenticated: boolean;
  /**
   * 当前账号能否看到「自进化 / 运行日志」—— 由服务端按教师权限判定
   * （见 `lib/account.ts#canViewInternalDiagnostics`）。
   * 默认 `false`：服务端确认之前一律不渲染，宁可不闪也不误显。
   */
  canViewDiagnostics: boolean;
  loading: boolean;
  muted: boolean;
  setMuted: (next: boolean) => void;
  refreshLogs: () => void;
  requestNudge: () => Promise<void>;
}

function readMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function useCompanion(language: UiLanguage): UseCompanionResult {
  const pathname = usePathname();
  const [state, setState] = useState<LearningState | null>(null);
  const [logs, setLogs] = useState<CompanionEvent[]>([]);
  const [evolution, setEvolution] = useState<CompanionEvolutionInfo | null>(null);
  const [connected, setConnected] = useState(false);
  const [authenticated, setAuthenticated] = useState(true);
  const [authResolved, setAuthResolved] = useState(false);
  const [canViewDiagnostics, setCanViewDiagnostics] = useState(false);
  const [loading, setLoading] = useState(true);
  const [muted, setMutedState] = useState(false);

  const languageRef = useRef(language);
  languageRef.current = language;

  const esRef = useRef<EventSource | null>(null);
  const sseRetryRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stoppedRef = useRef(false);

  useEffect(() => {
    setMutedState(readMuted());
  }, []);

  const setMuted = useCallback((next: boolean) => {
    setMutedState(next);
    try {
      window.localStorage.setItem(MUTE_KEY, next ? '1' : '0');
    } catch {
      // localStorage 不可用
    }
  }, []);

  const pushEvent = useCallback((event: CompanionEvent) => {
    setLogs((current) => {
      if (current.some((e) => e.id === event.id)) return current;
      return [event, ...current].slice(0, LOG_BUFFER);
    });
  }, []);

  // ---- presence 上报 ----
  const reportPresence = useCallback(() => {
    if (typeof document === 'undefined') return;
    const payload = {
      route: pathname,
      visibility: document.visibilityState === 'hidden' ? 'hidden' : 'visible',
      language: languageRef.current,
    };
    void fetch('/api/companion/presence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
    })
      .then(async (response) => {
        if (!response.ok) return;
        const data = (await response.json().catch(() => null)) as
          | { authenticated?: boolean; diagnostics?: boolean; state?: LearningState | null }
          | null;
        if (!data) return;
        const isAuthenticated = data.authenticated !== false;
        setAuthenticated(isAuthenticated);
        setAuthResolved(true);
        setCanViewDiagnostics(data.diagnostics === true);
        if (isAuthenticated) {
          if (data.state) setState(data.state);
        } else {
          setConnected(false);
          setLoading(false);
        }
      })
      .catch(() => {
        // 上报失败不影响界面
      });
  }, [pathname]);

  useEffect(() => {
    reportPresence();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') reportPresence();
    }, PRESENCE_INTERVAL_MS);

    const onVisibility = () => reportPresence();
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [reportPresence]);

  // 语言切换：立刻补一次 presence。心跳按 presence 里记的语言推导状态，
  // 所以这里晚一秒，右下角的气泡文案就晚一秒跟着页面语言变。
  const languageReportedRef = useRef(language);
  useEffect(() => {
    if (languageReportedRef.current === language) return;
    languageReportedRef.current = language;
    reportPresence();
  }, [language, reportPresence]);

  // ---- 日志首拉 ----
  const refreshLogs = useCallback(() => {
    if (!authResolved || !authenticated) return;
    void fetch(`/api/companion/log?tail=${LOG_BUFFER}`, { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return;
        const data = (await response.json().catch(() => null)) as
          | { events?: CompanionEvent[]; evolution?: CompanionEvolutionInfo | null; diagnostics?: boolean }
          | null;
        if (!data) return;
        setCanViewDiagnostics(data.diagnostics === true);
        if (data.events) setLogs(data.events);
        setEvolution(data.evolution ?? null);
      })
      .catch(() => undefined);
  }, [authResolved, authenticated]);

  useEffect(() => {
    refreshLogs();
  }, [refreshLogs]);

  // ---- SSE（失败降级轮询）----
  // `language` 在依赖里：切换页面语言即断开重连，服务端会用新语言重推首帧状态。
  useEffect(() => {
    stoppedRef.current = false;

    // Anonymous visitors have no stream: opening one only yields repeated 401s.
    if (!authResolved || !authenticated) return;

    const startPolling = () => {
      const poll = setInterval(() => {
        void fetch(`/api/companion/state?${companionLanguageQuery(languageRef.current)}`, {
          cache: 'no-store',
        })
          .then(async (response) => {
            if (!response.ok) return;
            const data = (await response.json().catch(() => null)) as
              | { authenticated?: boolean; diagnostics?: boolean; state?: LearningState | null }
              | null;
            if (!data) return;
            setAuthenticated(data.authenticated !== false);
            setCanViewDiagnostics(data.diagnostics === true);
            if (data.state) setState(data.state);
            setLoading(false);
          })
          .catch(() => undefined);
      }, POLL_INTERVAL_MS);
      return () => clearInterval(poll);
    };

    let stopPolling: (() => void) | null = null;

    const connect = () => {
      if (stoppedRef.current) return;
      if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
        stopPolling = startPolling();
        return;
      }

      const es = new EventSource(`/api/companion/stream?${companionLanguageQuery(language)}`);
      esRef.current = es;

      es.addEventListener('ready', (event) => {
        try {
          const data = JSON.parse((event as MessageEvent).data) as { diagnostics?: boolean };
          setCanViewDiagnostics(data.diagnostics === true);
        } catch {
          // 坏帧不影响连接状态
        }
        setConnected(true);
        setLoading(false);
      });

      es.addEventListener('state', (event) => {
        try {
          setState(JSON.parse((event as MessageEvent).data) as LearningState);
          setConnected(true);
          setLoading(false);
        } catch {
          // 忽略坏帧
        }
      });

      es.addEventListener('log', (event) => {
        try {
          pushEvent(JSON.parse((event as MessageEvent).data) as CompanionEvent);
        } catch {
          // 忽略坏帧
        }
      });

      es.onerror = () => {
        setConnected(false);
        es.close();
        esRef.current = null;
        if (!stopPolling) stopPolling = startPolling();
        if (!stoppedRef.current) {
          sseRetryRef.current = setTimeout(() => {
            stopPolling?.();
            stopPolling = null;
            connect();
          }, SSE_RETRY_MS);
        }
      };
    };

    connect();

    return () => {
      stoppedRef.current = true;
      if (sseRetryRef.current) clearTimeout(sseRetryRef.current);
      esRef.current?.close();
      esRef.current = null;
      stopPolling?.();
    };
  }, [pushEvent, language, authResolved, authenticated]);

  const requestNudge = useCallback(async () => {
    if (!authenticated) return;
    try {
      await fetch(`/api/companion/nudge?${companionLanguageQuery(languageRef.current)}`, {
        method: 'POST',
        cache: 'no-store',
      });
      reportPresence();
      refreshLogs();
    } catch {
      // 静默失败
    }
  }, [reportPresence, refreshLogs, authenticated]);

  return {
    state,
    logs,
    evolution,
    connected,
    authenticated,
    canViewDiagnostics,
    loading,
    muted,
    setMuted,
    refreshLogs,
    requestNudge,
  };
}
