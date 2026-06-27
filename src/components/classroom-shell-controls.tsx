import { PointerEvent, RefObject } from 'react';
import type {
  ScenePlaybackAction,
  SupportNeed,
  SupportScript,
  VoiceAsrState,
  VoiceRecorderState,
  VoiceTtsState,
} from '@/components/classroom-shell-types';
import type { AgentRun, AgentTraceEvent, ASRProviderId, GeneratedAgent, GeneratedScene, TTSProviderId } from '@/lib/types';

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
}

function formatTraceEventLabel(ui: Record<string, string>, event: AgentTraceEvent) {
  switch (event.type) {
    case 'thinking':
      return ui.traceThinking;
    case 'tool_use':
      return ui.traceToolUse;
    case 'tool_result':
      return ui.traceToolResult;
    case 'error':
      return ui.traceError;
    case 'completed':
      return ui.traceCompleted;
    case 'failed':
      return ui.traceFailed;
    default:
      return ui.traceText;
  }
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
      <div className="cr-ctrl__section">
        <div className="cr-ctrl__section-head">
          <h3 className="cr-ctrl__section-title">{ui.actionTimeline}</h3>
          <button type="button" className="cr-action-list-toggle" onClick={onToggleActionTrack}>
            {isActionTrackCollapsed ? '▼' : '▲'} {isActionTrackCollapsed ? ui.expand : ui.collapse}
          </button>
        </div>
        {!isActionTrackCollapsed && (
          <>
            <div className="cr-action-card">
              <strong className="cr-action-card__now">
                {activePlaybackAction ? `${activePlaybackAction.actor} · ${activePlaybackAction.label}` : ui.scenePaused}
              </strong>
            </div>
            <div className="cr-action-list">
              {currentSceneActions.map((action, index) => (
                <div
                  key={action.id}
                  className={
                    index === activeActionIndex
                      ? 'cr-action-item cr-action-item--active'
                      : index < activeActionIndex
                        ? 'cr-action-item cr-action-item--done'
                        : 'cr-action-item'
                  }
                >
                  <span className="cr-action-item__num">{index + 1}</span>
                  <div>
                    <strong>{action.label}</strong>
                    <p>{action.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="cr-ctrl__section">
        <div className="cr-ctrl__section-head">
          <h3 className="cr-ctrl__section-title">{ui.traceTitle}</h3>
          <span className="cr-status">{traceRuns.length} {ui.traceRunCountSuffix}</span>
        </div>
        {traceRuns.length > 0 ? (
          <>
            <div className="cr-action-list">
              {[...traceRuns].reverse().map((run) => (
                <button
                  key={run.id}
                  type="button"
                  className={selectedTraceRun?.id === run.id ? 'cr-action-item cr-action-item--active' : 'cr-action-item'}
                  onClick={() => onSelectTraceRun(run.id)}
                >
                  <span className="cr-action-item__num">{run.role.charAt(0).toUpperCase()}</span>
                  <div>
                    <strong>{run.speaker}</strong>
                    <p>{`${run.events.length} ${ui.traceEventCountSuffix}`}</p>
                  </div>
                </button>
              ))}
            </div>
            {selectedTraceRun ? (
              <div className="cr-chat__scroll">
                {selectedTraceRun.events.map((event) => (
                  <div key={event.id} className="cr-bubble cr-bubble--assistant">
                    <div className="cr-bubble__head">
                      <strong>{formatTraceEventLabel(ui, event)}</strong>
                      <span>{event.tool || `#${event.seq}`}</span>
                    </div>
                    {event.content ? <p>{event.content}</p> : null}
                    {event.output ? <pre>{event.output}</pre> : null}
                    {!event.output && event.input ? <pre>{JSON.stringify(event.input, null, 2)}</pre> : null}
                    {event.error ? <p>{event.error}</p> : null}
                  </div>
                ))}
              </div>
            ) : null}
          </>
        ) : (
          <p className="cr-status">{ui.traceEmpty}</p>
        )}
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
          {voiceEnabled ? (
            <button
              type="button"
              className="cr-btn"
              onClick={onServerASRAudio}
              disabled={isServerASRBusy}
            >
              {isServerASRBusy
                ? ui.serverAsrBusy
                : recorder.isRecording
                  ? ui.stopUpload
                  : recorder.isSupported
                    ? `${ui.serverMic} (${asrProviderId})`
                    : ui.serverAsr}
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
          <button type="button" className="cr-btn cr-btn--accent" onClick={onJoinTopic}>
            {ui.joinTopic}
          </button>
          <button type="button" className="cr-btn cr-btn--mentorpal" onClick={onOpenMentorPal}>
            {ui.openMentorPal}
          </button>
        </div>
      </div>
      <div className="cr-ctrl__section">
        <textarea
          className="cr-input"
          value={mergedComposer}
          aria-label={ui.inputPlaceholder}
          onChange={(event) => onComposerChange(event.target.value)}
          rows={supportMode ? 2 : 3}
          placeholder={ui.inputPlaceholder}
        />
        {voiceEnabled && asr.error ? <p className="cr-status cr-status--error">{asr.error}</p> : null}
        {voiceEnabled && asr.isRecording ? <p className="cr-status">{ui.recording}</p> : null}
        {voiceEnabled && !asr.isSupported ? <p className="cr-status cr-status--error">{ui.asrNotSupported}</p> : null}
        {voiceEnabled && recorder.error ? <p className="cr-status cr-status--error">{recorder.error}</p> : null}
        {voiceEnabled && recorder.isRecording ? <p className="cr-status">{ui.serverAsrRecording}</p> : null}
        {!voiceEnabled ? <p className="cr-status">{ui.voiceDisabled}</p> : null}
        {serverVoiceStatus ? <p className="cr-status">{serverVoiceStatus}</p> : null}
        {voiceEnabled && tts.isSpeaking ? <p className="cr-status">{ui.ttsSpeaking}</p> : null}
        {voiceEnabled ? (
          <div className={supportMode ? 'cr-voice-settings cr-voice-settings--support' : 'cr-voice-settings'}>
            <label className="cr-voice-settings__item">
              <span>{ui.asrProvider}</span>
              <select value={asrProviderId} onChange={(event) => onSetAsrProviderId(event.target.value as ASRProviderId)}>
                <option value="mock">mock</option>
                <option value="openai-whisper" disabled={!asrProviderEnabled['openai-whisper']}>openai-whisper</option>
              </select>
            </label>
            <label className="cr-voice-settings__item">
              <span>{ui.ttsProvider}</span>
              <select value={ttsProviderId} onChange={(event) => onSetTtsProviderId(event.target.value as TTSProviderId)}>
                <option value="mock" disabled={!ttsProviderEnabled.mock}>mock</option>
                <option value="minimum-local" disabled={!ttsProviderEnabled['minimum-local']}>minimum-local</option>
                <option value="edge-tts" disabled={!ttsProviderEnabled['edge-tts']}>edge-tts</option>
              </select>
            </label>
            <label className="cr-voice-settings__item">
              <span>{ui.language}</span>
              <select value={voiceLanguage} onChange={(event) => onSetVoiceLanguage(event.target.value as 'zh-CN' | 'en-US' | 'es-ES')}>
                <option value="zh-CN">zh-CN</option>
                <option value="en-US">en-US</option>
                <option value="es-ES">es-ES</option>
              </select>
            </label>
            {supportMode ? null : (
              <label className="cr-voice-settings__item">
                <span>{ui.rate}</span>
                <input type="range" min={0.5} max={2} step={0.1} value={ttsRate} onChange={(event) => onSetTtsRate(Number(event.target.value))} />
                <small>{ttsRate.toFixed(1)}x</small>
              </label>
            )}
            {supportMode ? null : (
              <label className="cr-voice-settings__item">
                <span>{ui.volume}</span>
                <input type="range" min={0} max={1} step={0.1} value={ttsVolume} onChange={(event) => onSetTtsVolume(Number(event.target.value))} />
                <small>{Math.round(ttsVolume * 100)}%</small>
              </label>
            )}
            {supportMode ? null : (
              <label className="cr-voice-settings__item cr-voice-settings__toggle">
                <input type="checkbox" checked={ttsMuted} onChange={(event) => onSetTtsMuted(event.target.checked)} />
                <span>{ui.muteTts}</span>
              </label>
            )}
          </div>
        ) : null}
      </div>
      {supportMode ? (
        <div className="cr-support-card" aria-label={ui.supportMode}>
          <div className="cr-support-card__head">
            <strong>{ui.supportModeOn}</strong>
            <span>{ui.supportModeHint}</span>
          </div>
          <div className="cr-support-card__step">
            <h3>{ui.oneStepTitle}</h3>
            <ul>
              <li>{ui.oneStepAsk}</li>
              <li>{ui.oneStepListen}</li>
              <li>{ui.oneStepJoin}</li>
            </ul>
          </div>
          <div className="cr-script-strip">
            <span className="cr-eyebrow">{ui.supportNeeds}</span>
            <div className="cr-script-strip__btns">
              {supportNeeds.map((need) => (
                <button
                  key={need.id}
                  type="button"
                  className={selectedSupportNeed === need.label ? 'cr-script-chip cr-script-chip--active' : 'cr-script-chip'}
                  onClick={() => onApplySupportText(need.text, need.label)}
                >
                  {need.label}
                </button>
              ))}
            </div>
          </div>
          <div className="cr-script-strip">
            <span className="cr-eyebrow">{ui.socialScripts}</span>
            <div className="cr-script-strip__btns">
              {supportScripts.map((script) => (
                <button
                  key={script.id}
                  type="button"
                  className="cr-script-chip"
                  onClick={() => onApplySupportText(script.text)}
                >
                  {script.label}
                </button>
              ))}
            </div>
          </div>
          {latestTeacherReply ? (
            <div className="cr-teacher-card" aria-label={ui.teacherSupportCard}>
              <span className="cr-eyebrow">{ui.teacherSupportCard}</span>
              <div className="cr-teacher-card__item">
                <strong>{ui.teacherNow}</strong>
                <p>{teacherSupportSegments.now}</p>
              </div>
              <div className="cr-teacher-card__item">
                <strong>{ui.teacherNext}</strong>
                <p>{teacherSupportSegments.next}</p>
              </div>
              {teacherSupportSegments.sayBack ? (
                <div className="cr-teacher-card__item">
                  <strong>{ui.teacherSayBack}</strong>
                  <p>{teacherSupportSegments.sayBack}</p>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
