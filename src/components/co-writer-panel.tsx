'use client';

import { useState, useRef, useEffect, useCallback, type ReactNode } from 'react';
import type { CoWriterAction, CoWriterEdit } from '@/lib/types';
import { Scissors, PenLine, Languages, BarChart3, Search } from 'lucide-react';

interface CoWriterPanelProps {
  classroomId: string;
  sceneId: string;
  onApplyEdit?: (edit: CoWriterEdit) => void;
  onGenerateChart?: (text: string) => void;
}

export function CoWriterPanel({ classroomId, sceneId, onApplyEdit, onGenerateChart }: CoWriterPanelProps) {
  const [selectedText, setSelectedText] = useState('');
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [action, setAction] = useState<CoWriterAction | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const ensureSessionId = useCallback(async () => {
    if (sessionId) return sessionId;

    const response = await fetch('/api/tutor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create-session',
        learnerId: `cowriter-${classroomId}-${sceneId}`,
        linkedClassroomId: classroomId,
        knowledgeBaseId: classroomId,
        initialCapabilities: ['post-class-qna'],
      }),
    });

    const payload = await response.json();
    const nextSessionId: string | undefined = payload.session?.sessionId;
    if (!response.ok || !nextSessionId) {
      throw new Error(payload.error || 'Unable to create co-writer session');
    }

    setSessionId(nextSessionId);
    return nextSessionId;
  }, [classroomId, sceneId, sessionId]);

  const handleSelection = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      setPosition(null);
      setSelectedText('');
      return;
    }
    const text = sel.toString().trim();
    if (!text || text.length < 3) {
      setPosition(null);
      return;
    }
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    setSelectedText(text);
    setPosition({ x: rect.left + rect.width / 2, y: rect.top - 48 });
    setResult(null);
    setAction(null);
  }, []);

  useEffect(() => {
    document.addEventListener('mouseup', handleSelection);
    return () => document.removeEventListener('mouseup', handleSelection);
  }, [handleSelection]);

  useEffect(() => {
    setSessionId(null);
  }, [sceneId]);

  const runAction = async (chosenAction: CoWriterAction) => {
    if (!selectedText) return;
    setLoading(true);
    setAction(chosenAction);
    setResult(null);

    try {
      if (chosenAction === 'visualize') {
        onGenerateChart?.(selectedText);
        setResult('已触发图表生成');
        return;
      }

      const activeSessionId = await ensureSessionId();
      const res = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send-message',
          sessionId: activeSessionId,
          capability: chosenAction === 'research' ? 'deep-research' : 'post-class-qna',
          message: `[CoWriter Action: ${chosenAction}]\nSelected text: "${selectedText}"\nPlease return ONLY the rewritten text, no explanation.`,
        }),
      });
      const data = await res.json();
      const reply: string = data.reply || '';

      if (chosenAction === 'research') {
        setResult(reply.slice(0, 300));
      } else {
        // simplify / expand / translate
        const cleanReply = reply.replace(/^["']|["']$/g, '').trim();
        setResult(cleanReply || reply);
      }
    } catch {
      setResult('处理失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  const handleApply = () => {
    if (!result || !action || action === 'visualize' || action === 'research') return;
    const edit: CoWriterEdit = {
      id: `edit-${Date.now()}`,
      originalText: selectedText,
      editedText: result,
      action,
      applied: true,
      timestamp: Date.now(),
    };
    onApplyEdit?.(edit);
    setPosition(null);
    setResult(null);
  };

  const canApplyEdit = Boolean(onApplyEdit) && action !== 'visualize' && action !== 'research';

  if (!position) return null;

  const actions: { key: CoWriterAction; label: string; icon: ReactNode }[] = [
    { key: 'simplify', label: '简化', icon: <Scissors size={16} /> },
    { key: 'expand', label: '扩展', icon: <PenLine size={16} /> },
    { key: 'translate', label: '翻译', icon: <Languages size={16} /> },
    { key: 'visualize', label: '图表', icon: <BarChart3 size={16} /> },
    { key: 'research', label: '搜索', icon: <Search size={16} /> },
  ];
  const availableActions = actions.filter((item) => {
    if (item.key === 'visualize') return Boolean(onGenerateChart);
    if (item.key === 'research') return true;
    return Boolean(onApplyEdit);
  });

  return (
    <div
      ref={panelRef}
      className="fixed z-50 bg-white border border-gray-200 shadow-xl rounded-xl px-3 py-2 flex flex-col gap-2"
      style={{
        left: Math.min(Math.max(position.x - 140, 8), window.innerWidth - 290),
        top: Math.max(position.y, 8),
        minWidth: 280,
      }}
    >
      {!result && (
        <div className="flex gap-1">
          {availableActions.map((a) => (
            <button
              key={a.key}
              onClick={() => runAction(a.key)}
              disabled={loading}
              className="flex-1 flex flex-col items-center gap-0.5 px-2 py-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-50 text-xs"
            >
              <span className="text-base">{a.icon}</span>
              <span className="text-gray-700">{a.label}</span>
            </button>
          ))}
        </div>
      )}

      {loading && (
        <div className="text-xs text-gray-500 text-center py-1">处理中...</div>
      )}

      {result && !loading && (
        <div className="space-y-2">
          <div className="text-xs text-gray-500 mb-1">{action === 'research' ? '搜索结果' : '改写结果'}</div>
          <div className="text-sm text-gray-800 bg-gray-50 rounded-lg px-3 py-2 max-h-40 overflow-y-auto">
            {result}
          </div>
          <div className="flex gap-2">
            {canApplyEdit && (
              <button
                onClick={handleApply}
                className="flex-1 bg-blue-600 text-white text-xs px-3 py-1.5 rounded-lg hover:bg-blue-700"
              >
                应用修改
              </button>
            )}
            <button
              onClick={() => {
                setResult(null);
                setAction(null);
              }}
              className="flex-1 border border-gray-300 text-xs px-3 py-1.5 rounded-lg hover:bg-gray-50"
            >
              返回
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
