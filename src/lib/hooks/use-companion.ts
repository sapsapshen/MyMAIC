'use client';

/**
 * useCompanion — 学习伴侣的数据层。
 *
 * 三件事：
 *   1. 上报 presence（路由 / 可见性 / 语言），让服务端知道"用户访问时间"
 *   2. 订阅 SSE 拿实时状态与日志；SSE 不可用时降级为 30s 轮询
 *   3. 暴露静音开关与"给我建议"动作
 *
 * 静音只影响前端是否显示气泡，不停止服务端记录（日志连续性必须保留）。
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { UiLanguage } from '@/lib/i18n';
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
          | { authenticated?: boolean; state?: LearningState | null }
          | null;
        if (!data) return;
        setAuthenticated(data.authenticated !== false);
        if (data.state) setState(data.state);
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

  // ---- 日志首拉 ----
  const refreshLogs = useCallback(() => {
    void fetch(`/api/companion/log?tail=${LOG_BUFFER}`, { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return;
        const data = (await response.json().catch(() => null)) as
          | { events?: CompanionEvent[]; evolution?: CompanionEvolutionInfo }
          | null;
        if (!data) return;
        if (data.events) setLogs(data.events);
        if (data.evolution) setEvolution(data.evolution);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    refreshLogs();
  }, [refreshLogs]);

  // ---- SSE（失败降级轮询）----
  useEffect(() => {
    stoppedRef.current = false;

    const startPolling = () => {
      const poll = setInterval(() => {
        void fetch('/api/companion/state', { cache: 'no-store' })
          .then(async (response) => {
            if (!response.ok) return;
            const data = (await response.json().catch(() => null)) as
              | { authenticated?: boolean; state?: LearningState | null }
              | null;
            if (!data) return;
            setAuthenticated(data.authenticated !== false);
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

      const es = new EventSource('/api/companion/stream');
      esRef.current = es;

      es.addEventListener('ready', () => {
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
  }, [pushEvent]);

  const requestNudge = useCallback(async () => {
    try {
      await fetch('/api/companion/nudge', { method: 'POST', cache: 'no-store' });
      reportPresence();
      refreshLogs();
    } catch {
      // 静默失败
    }
  }, [reportPresence, refreshLogs]);

  return {
    state,
    logs,
    evolution,
    connected,
    authenticated,
    loading,
    muted,
    setMuted,
    refreshLogs,
    requestNudge,
  };
}
