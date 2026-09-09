import { PointerEvent, RefObject } from 'react';
import type {
  ChatLine,
  ScenePlaybackAction,
  SupportNeed,
  SupportScript,
  VoiceAsrState,
  VoiceRecorderState,
  VoiceTtsState,
} from '@/components/classroom-shell-types';
import type { AgentRun, ASRProviderId, GeneratedAgent, GeneratedScene, TTSProviderId } from '@/lib/types';

interface TeacherSupportSegments {
  now: string;
  next: string;
  sayBack?: string;
}

interface ClassroomShellControlsProps {
  ui: Record<string, string>;
  language: 'zh-CN' | 'en-US' | 'es-ES';
  roundtablePanelRef: RefObject<HTMLElement | null>;
  effectiveDraggable: boolean;
  supportMode: boolean;
  panelPosition: { x: number; y: number };
  activeAgents: GeneratedAgent[];
  isActionTrackCollapsed: boolean;
  currentSceneActions: ScenePlaybackAction[];
  activeActionIndex: number;
  currentScene?: GeneratedScene;
  activePlaybackAction: ScenePlaybackAction | null;
  voiceEnabled: boolean;
  isScenePlaying: boolean;
  isServerASRBusy: boolean;
  isServerTTSBusy: boolean;
  isAgentReplyBusy: boolean;
  asrProviderId: ASRProviderId;
  ttsProviderId: TTSProviderId;
  voiceLanguage: 'zh-CN' | 'en-US' | 'es-ES';
  ttsRate: number;
  ttsVolume: number;
  ttsMuted: boolean;
  mergedComposer: string;
  selectedSupportNeed: string | null;
  supportNeeds: SupportNeed[];
  supportScripts: SupportScript[];
  latestTeacherReply: string;
  teacherSupportSegments: TeacherSupportSegments;
  traceRuns: AgentRun[];
  selectedTraceRun: AgentRun | null;
  asrProviderEnabled: Record<ASRProviderId, boolean>;
  ttsProviderEnabled: Record<TTSProviderId, boolean>;
  asr: VoiceAsrState;
  recorder: VoiceRecorderState;
  tts: VoiceTtsState;
  serverVoiceStatus: string | null;
  discussionStatus: 'idle' | 'running' | 'done';
  discussionRound: number;
  discussionTotalRounds: number;
  onStartDiscussion: () => void;
  onDragStart: (event: PointerEvent<HTMLButtonElement>) => void;
  onDragMove: (event: PointerEvent<HTMLButtonElement>) => void;
  onDragEnd: () => void;
  onToggleActionTrack: () => void;
  onTogglePlay: () => void;
  onPlaybackPrevious: () => void;
  onPlaybackNext: () => void;
  onVoiceToggle: () => void;
  onServerASRAudio: () => void;
  onAsk: () => void;
  onSpeakLatest: () => void;
  onJoinTopic: () => void;
  onComposerChange: (value: string) => void;
  onSetAsrProviderId: (value: ASRProviderId) => void;
  onSetTtsProviderId: (value: TTSProviderId) => void;
  onSetVoiceLanguage: (value: 'zh-CN' | 'en-US' | 'es-ES') => void;
  onSetTtsRate: (value: number) => void;
  onSetTtsVolume: (value: number) => void;
  onSetTtsMuted: (value: boolean) => void;
  onSelectTraceRun: (runId: string) => void;
  onAgentClick: (agentId: string) => void;
  onApplySupportText: (text: string, needLabel?: string) => void;
  onOpenMentorPal: () => void;
  chatLines: ChatLine[];
  formatChatTime: (timestamp: number) => string;
  onChatBubbleClick?: (lineId: string) => void;
  chatPanelRef: RefObject<HTMLElement | null>;
  chatPanelPosition: { x: number; y: number };
  onChatDragStart: (event: PointerEvent<HTMLButtonElement>) => void;
  onChatDragMove: (event: PointerEvent<HTMLButtonElement>) => void;
  onChatDragEnd: () => void;
}

export function ClassroomShellControls({
  ui,
  language,
  roundtablePanelRef,
  effectiveDraggable,
  supportMode,
  panelPosition,
  activeAgents,
  isActionTrackCollapsed,
  currentSceneActions,
  activeActionIndex,
  activePlaybackAction,
  voiceEnabled,
  isScenePlaying,
  isServerASRBusy,
  isServerTTSBusy,
  isAgentReplyBusy,
  asrProviderId,
  ttsProviderId,
  voiceLanguage,
  ttsRate,
  ttsVolume,
  ttsMuted,
  mergedComposer,
  selectedSupportNeed,
  supportNeeds,
  supportScripts,
  latestTeacherReply,
  teacherSupportSegments,
  traceRuns,
  selectedTraceRun,
  asrProviderEnabled,
  ttsProviderEnabled,
  asr,
  recorder,
  tts,
  serverVoiceStatus,
  discussionStatus,
  discussionRound,
  discussionTotalRounds,
  onStartDiscussion,
  onDragStart,
  onDragMove,
  onDragEnd,
  onToggleActionTrack,
  onTogglePlay,
  onPlaybackPrevious,
  onPlaybackNext,
  onVoiceToggle,
  onServerASRAudio,
  onAsk,
  onSpeakLatest,
  onJoinTopic,
  onComposerChange,
  onSetAsrProviderId,
  onSetTtsProviderId,
  onSetVoiceLanguage,
  onSetTtsRate,
  onSetTtsVolume,
  onSetTtsMuted,
  onSelectTraceRun,
  onAgentClick,
  onApplySupportText,
  onOpenMentorPal,
  chatLines,
  formatChatTime,
  onChatBubbleClick,
  chatPanelRef,
  chatPanelPosition,
  onChatDragStart,
  onChatDragMove,
  onChatDragEnd,
}: ClassroomShellControlsProps) {
  return (
    <section
      ref={roundtablePanelRef}
      className={effectiveDraggable ? 'cr-ctrl cr-ctrl--draggable' : (supportMode ? 'cr-ctrl cr-ctrl--support' : 'cr-ctrl')}
      style={effectiveDraggable ? { transform: `translate(${panelPosition.x}px, ${panelPosition.y}px)` } : undefined}
      aria-label={ui.quickActions}
    >
      {effectiveDraggable ? (
        <div className="cr-drag-hint" role="note" aria-live="polite">
          <button
            type="button"
            className="cr-drag-handle"
            onPointerDown={onDragStart}
            onPointerMove={onDragMove}
            onPointerUp={onDragEnd}
            onPointerCancel={onDragEnd}
            aria-label={ui.dragHandle}
          >
            <span />
          </button>
          <p>{ui.dragHint}</p>
        </div>
      ) : null}
      <div className="cr-ctrl__section">
        <h3 className="cr-ctrl__section-title">{ui.participants}</h3>
        <div className="cr-ctrl__roster">
          {activeAgents.map((agent) => (
            <button
              key={agent.id}
              type="button"
              className={`cr-avatar-chip cr-avatar-chip--clickable cr-avatar-chip--${agent.role}`}
              style={{ borderColor: agent.accentColor }}
              onClick={() => onAgentClick(agent.id)}
              title={language === 'zh-CN' ? `查看 ${agent.name} 的轨迹` : language === 'es-ES' ? `Ver trazas de ${agent.name}` : `View trace of ${agent.name}`}
            >
              {agent.name}
            </button>
          ))}
        </div>
      </div>
      <div className="cr-ctrl__section cr-ctrl__section--discussion">
        <h3 className="cr-ctrl__section-title">{ui.roundtableTitle}</h3>
        <div className="cr-discussion">
          <button
            type="button"
            className="cr-btn cr-btn--discussion"
            onClick={onStartDiscussion}
            disabled={discussionStatus === 'running'}
          >
            {discussionStatus === 'running'
              ? ui.discussionBusy
              : discussionStatus === 'done'
                ? ui.restartDiscussion
                : ui.startDiscussion}
          </button>
          <span className="cr-discussion__status">
            {discussionStatus === 'idle'
              ? (ui.discussionRoundsTotal || '').replace('{count}', String(discussionTotalRounds))
              : (ui.discussionRoundOf || '').replace('{current}', String(Math.min(discussionRound, discussionTotalRounds))).replace('{total}', String(discussionTotalRounds))}
          </span>
        </div>
      </div>
      <div className="cr-ctrl__section cr-ctrl__section--timeline" hidden aria-hidden="true" />
      <div className="cr-ctrl__section cr-ctrl__section--trace" hidden aria-hidden="true" />
      <div className="cr-ctrl__section cr-ctrl__chat">
        <h3 className="cr-ctrl__section-title">{ui.chat}</h3>
        <div className="cr-chat__scroll">
          {chatLines.map((line) => (
            <div
              key={line.id}
              className={`cr-bubble cr-bubble--${line.role}${onChatBubbleClick ? ' cr-bubble--clickable' : ''}`}
              onClick={onChatBubbleClick ? () => onChatBubbleClick(line.id) : undefined}
              role={onChatBubbleClick ? 'button' : undefined}
              tabIndex={onChatBubbleClick ? 0 : undefined}
              onKeyDown={onChatBubbleClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onChatBubbleClick(line.id); } } : undefined}
            >
              <div className="cr-bubble__head">
                <strong>{line.speaker}</strong>
                {supportMode ? null : <span>{ui.chatTimestampPrefix} {formatChatTime(line.createdAt)}</span>}
              </div>
              <p>{line.text}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="cr-ctrl__section">
        <h3 className="cr-ctrl__section-title">{ui.quickActions}</h3>
        <div className="cr-ctrl__controls">
          <button type="button" className="cr-btn" onClick={onTogglePlay}>
            {isScenePlaying ? ui.pause : ui.play}
          </button>
          <button type="button" className="cr-btn" onClick={onPlaybackPrevious}>
            {ui.previousStep}
          </button>
          <button type="button" className="cr-btn" onClick={onPlaybackNext}>
            {ui.nextStep}
          </button>
          {voiceEnabled ? (
            <button
              type="button"
              className={asr.isRecording ? 'cr-btn cr-btn--danger' : 'cr-btn'}
              onClick={onVoiceToggle}
              disabled={isServerASRBusy}
            >
              {isServerASRBusy ? ui.asrBusy : asr.isRecording ? ui.stopVoice : ui.voice}
            </button>
          ) : null}
          <button type="button" className="cr-btn cr-btn--ask" onClick={onAsk} disabled={isAgentReplyBusy}>
            {isAgentReplyBusy ? ui.asking : ui.ask}
          </button>
          {voiceEnabled ? (
            <button
              type="button"
              className={tts.isSpeaking ? 'cr-btn cr-btn--danger' : 'cr-btn'}
              onClick={tts.isSpeaking ? tts.stop : onSpeakLatest}
              disabled={!tts.isSupported || isServerTTSBusy}
            >
              {isServerTTSBusy ? ui.ttsBusy : tts.isSpeaking ? ui.stopTts : ui.speakReply}
            </button>
          ) : null}
        </div>
      </div>
      <div className="cr-ctrl__section">
        <textarea
          className="cr-input"
          value={mergedComposer}
          aria-label={ui.inputPlaceholder}
          onChange={(event) => onComposerChange(event.target.value)}
          rows={2}
          placeholder={ui.inputPlaceholder}
        />
        {voiceEnabled && asr.error ? <p className="cr-status cr-status--error">{asr.error}</p> : null}
        {voiceEnabled && asr.isRecording ? <p className="cr-status">{ui.recording}</p> : null}
        {!voiceEnabled ? <p className="cr-status">{ui.voiceDisabled}</p> : null}
        {serverVoiceStatus ? <p className="cr-status">{serverVoiceStatus}</p> : null}
      </div>
    </section>
  );
}
