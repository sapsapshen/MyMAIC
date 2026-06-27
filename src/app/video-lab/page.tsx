'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { SiteLogo } from '@/components/site-logo';
import { buildVideoGenerationRuntimeSettings } from '@/lib/provider-settings';
import { useUiPreferences } from '@/lib/hooks/use-ui-preferences';
import { loadProviderSettings } from '@/lib/storage';
import type { VideoGenerationTask } from '@/lib/types';

const pollIntervalMs = 2500;
const maxPollAttempts = 80;
const maxPollAttemptsLocalSlideshow = 360;

function getPollMaxAttempts(task: Pick<VideoGenerationTask, 'mode'> | null | undefined) {
  return task?.mode === 'local-ppt-slideshow'
    ? maxPollAttemptsLocalSlideshow
    : maxPollAttempts;
}

export default function VideoLabPage() {
  const router = useRouter();
  const { isReady, language } = useUiPreferences();

  const text = language === 'zh-CN'
    ? {
        ready: '准备生成。',
        submitting: '正在提交本地视频合成任务...',
        submittedWaiting: '任务已提交，正在等待生成结果...',
        pollFailed: '视频轮询失败。',
        submitFailed: '视频提交失败。',
        generationFailed: '视频生成失败。',
        generationDone: '视频生成完成。',
        generating: '生成中... ',
        timeout: '轮询超时，请重试。',
        generationStatusFailed: '生成失败。',
        back: '返回',
        title: '本地视频合成实验室',
        subtitle: '输入提示词后，系统会在本机完成渲染与合成。',
        prompt: '提示词',
        promptPlaceholder: '示例：生成一段干净的教学动画，展示水循环过程，包含箭头、标签与平滑镜头运动。',
        aspectRatio: '画幅比例',
        duration: '时长（秒）',
        durationHint: '系统会按时长自动规划并本地合成。',
        resolution: '分辨率',
        generate: '生成视频',
        generatingBtn: '生成中...',
        output: '输出结果',
        noOutput: '暂无生成视频。',
        errorPrefix: '错误：',
        taskLabel: '任务',
        statusLabel: '状态',
        progressLabel: '进度',
        promptPresets: ['讲解动画', '概念拆解', '课堂收尾视频'],
        workbenchLabel: '任务台',
        workbenchSummary: '先明确镜头目标，再设定输出约束，最后在同一处查看结果。',
        stepDraftTitle: '1. 写镜头目标',
        stepDraftBody: '把场景、对象、镜头运动和字幕要求写清楚，避免一次塞太多花哨风格词。',
        stepControlTitle: '2. 定输出约束',
        stepControlBody: '画幅、时长和分辨率只保留生成真正需要的参数，便于反复迭代。',
        stepReviewTitle: '3. 看结果与进度',
        stepReviewBody: '生成中保留任务编号、状态和进度，完成后直接在当前页预览成片。',
      }
    : language === 'es-ES'
      ? {
          ready: 'Listo para generar.',
          submitting: 'Enviando tarea de sintesis local de video...',
          submittedWaiting: 'Tarea enviada. Esperando generación...',
          pollFailed: 'Falló la consulta del video.',
          submitFailed: 'Falló el envío del video.',
          generationFailed: 'Falló la generación de video.',
          generationDone: 'Generación de video completada.',
          generating: 'Generando... ',
          timeout: 'La consulta excedió el tiempo. Inténtalo de nuevo.',
          generationStatusFailed: 'La generación falló.',
          back: 'Volver',
          title: 'Laboratorio de sintesis local de video',
          subtitle: 'Ingresa un prompt y el sistema renderiza y compone localmente.',
          prompt: 'Prompt',
          promptPlaceholder: 'Ejemplo: Una animación educativa limpia del ciclo del agua con flechas, etiquetas y cámara suave.',
          aspectRatio: 'Relación de aspecto',
          duration: 'Duración (segundos)',
          durationHint: 'El sistema planifica por duración y compone localmente.',
          resolution: 'Resolución',
          generate: 'Generar video',
          generatingBtn: 'Generando...',
          output: 'Resultado',
          noOutput: 'Aún no hay video generado.',
          errorPrefix: 'Error: ',
          taskLabel: 'Tarea',
          statusLabel: 'Estado',
          progressLabel: 'Progreso',
          promptPresets: ['Animacion explicativa', 'Desglose de concepto', 'Cierre de clase'],
          workbenchLabel: 'Mesa de trabajo',
          workbenchSummary: 'Define el objetivo del plano, ajusta las restricciones de salida y revisa el resultado en el mismo lugar.',
          stepDraftTitle: '1. Definir objetivo',
          stepDraftBody: 'Describe escena, sujetos, movimiento de camara y subtitulos sin sobrecargar el prompt con estilos vagos.',
          stepControlTitle: '2. Ajustar salida',
          stepControlBody: 'Relacion, duracion y resolucion se mantienen como los unicos parametros que realmente afectan la entrega.',
          stepReviewTitle: '3. Revisar resultado',
          stepReviewBody: 'Conserva identificador, estado y progreso durante la generacion y reproduce el video aqui mismo al terminar.',
        }
    : {
        ready: 'Ready to generate.',
      submitting: 'Submitting local video synthesis task...',
        submittedWaiting: 'Task submitted. Waiting for generation...',
        pollFailed: 'Video polling failed.',
        submitFailed: 'Video submit failed.',
        generationFailed: 'Video generation failed.',
        generationDone: 'Video generation completed.',
        generating: 'Generating... ',
        timeout: 'Polling timed out. Please retry.',
        generationStatusFailed: 'Generation failed.',
        back: 'Back',
        title: 'Local Video Synthesis Lab',
        subtitle: 'Enter a prompt and the system renders and composes locally.',
        prompt: 'Prompt',
        promptPlaceholder: 'Example: A clean educational animation showing the water cycle with arrows, labels, and smooth camera movement.',
        aspectRatio: 'Aspect ratio',
        duration: 'Duration (seconds)',
        durationHint: 'The system plans by duration and composes locally.',
        resolution: 'Resolution',
        generate: 'Generate Video',
        generatingBtn: 'Generating...',
        output: 'Output',
        noOutput: 'No generated video yet.',
        errorPrefix: 'Error: ',
        taskLabel: 'Task',
        statusLabel: 'Status',
        progressLabel: 'Progress',
        promptPresets: ['Explainer animation', 'Concept breakdown', 'Class closing video'],
        workbenchLabel: 'Workbench',
        workbenchSummary: 'Define the shot goal, set only the output constraints that matter, and review the result in one place.',
        stepDraftTitle: '1. Define the shot',
        stepDraftBody: 'Describe the scene, subject, motion, and captions clearly instead of stacking vague style words.',
        stepControlTitle: '2. Set delivery constraints',
        stepControlBody: 'Aspect ratio, duration, and resolution stay as the only controls that materially affect the output.',
        stepReviewTitle: '3. Review the result',
        stepReviewBody: 'Keep the task id, status, and progress visible while rendering, then preview the finished file here.',
      };
  const workbenchSteps = useMemo(
    () => [
      { title: text.stepDraftTitle, body: text.stepDraftBody },
      { title: text.stepControlTitle, body: text.stepControlBody },
      { title: text.stepReviewTitle, body: text.stepReviewBody },
    ],
    [text.stepControlBody, text.stepControlTitle, text.stepDraftBody, text.stepDraftTitle, text.stepReviewBody, text.stepReviewTitle],
  );

  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '1:1' | '9:16'>('16:9');
  const [duration, setDuration] = useState<string>('');
  const [resolution, setResolution] = useState<'480p' | '720p' | '1080p'>('720p');
  const [task, setTask] = useState<VideoGenerationTask | null>(null);
  const [statusText, setStatusText] = useState(text.ready);
  const [error, setError] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  const canSubmit = useMemo(() => prompt.trim().length >= 8 && !isRunning, [prompt, isRunning]);

  const submit = async () => {
    if (!canSubmit) return;

    setIsRunning(true);
    setError(null);
    setTask(null);

    try {
      const providerSettings = loadProviderSettings();
      setStatusText(text.submitting);

      const submitResponse = await fetch('/api/video-generation/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          aspectRatio,
          duration: (() => {
            const parsed = Number(duration);
            return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
          })(),
          resolution,
          providerSettings: buildVideoGenerationRuntimeSettings(providerSettings),
        }),
      });

      const submitPayload = (await submitResponse.json().catch(() => ({}))) as {
        task?: VideoGenerationTask;
        error?: string;
      };

      if (!submitResponse.ok || !submitPayload.task) {
        const message = submitPayload.error || text.submitFailed;
        if (message === '条件（GPU）计算资源不满足使用') {
          window.alert(message);
        }
        throw new Error(message);
      }

      let currentTask = submitPayload.task;
      setTask(currentTask);
      setStatusText(text.submittedWaiting);

      const maxAttemptsForTask = getPollMaxAttempts(submitPayload.task);
      for (let attempt = 0; attempt < maxAttemptsForTask; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, pollIntervalMs));

        const pollResponse = await fetch(`/api/video-generation/task/${currentTask.id}`);
        const pollPayload = (await pollResponse.json().catch(() => ({}))) as {
          task?: VideoGenerationTask;
          error?: string;
        };

        if (!pollResponse.ok || !pollPayload.task) {
          throw new Error(pollPayload.error || text.pollFailed);
        }

        currentTask = pollPayload.task;
        setTask(currentTask);

        if (currentTask.status === 'failed') {
          throw new Error(currentTask.error || text.generationFailed);
        }

        if (currentTask.status === 'completed' && currentTask.outputUrl) {
          setStatusText(text.generationDone);
          setIsRunning(false);
          return;
        }

        const stageSuffix = currentTask.stageMessage ? ` · ${currentTask.stageMessage}` : '';
        setStatusText(`${text.generating}${currentTask.progress}%${stageSuffix}`);
      }

      throw new Error(text.timeout);
    } catch (err) {
      setError(err instanceof Error ? err.message : text.generationFailed);
      setStatusText(text.generationStatusFailed);
    } finally {
      setIsRunning(false);
    }
  };

  if (!isReady) {
    return <main className="preview-page settings-page video-lab-page" />;
  }

  return (
    <main className="preview-page settings-page video-lab-page">

      <section className="settings-card video-lab-card video-lab-flat-layout">
        <header className="settings-header">
          <div className="page-topbar video-lab-topbar">
            <button type="button" className="back-button back-button--inline" onClick={() => router.push('/')}>
              {text.back}
            </button>
            <div className="page-logo-wrap page-logo-wrap--inline">
              <SiteLogo variant="auto" />
            </div>
            <div className="page-topbar__title">
              <p className="eyebrow">Local Renderer</p>
              <h1>{text.title}</h1>
            </div>
          </div>
        </header>

        <div className="video-lab-panels">
          <section className="video-lab-panel video-lab-panel--overview" aria-label={text.workbenchLabel}>
            <div className="video-lab-overview">
              <div className="video-lab-overview__header">
                <p className="panel-section__label">{text.workbenchLabel}</p>
                <p className="video-lab-overview__summary">{text.workbenchSummary}</p>
              </div>
              <div className="video-lab-overview__steps">
                {workbenchSteps.map((step) => (
                  <article key={step.title} className="video-lab-overview__step">
                    <strong>{step.title}</strong>
                    <p>{step.body}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>

          <div className="video-lab-panel">
            <p className="panel-section__label">{text.prompt}</p>
            <textarea
              id="video-lab-prompt"
              data-guide-focus="video-lab-prompt"
              className="composer-textarea video-lab-textarea"
              value={prompt}
              aria-label={text.prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder={text.promptPlaceholder}
            />
            <div className="video-lab-preset-row">
              {text.promptPresets.map((preset) => (
                <button key={preset} type="button" className="video-lab-preset" onClick={() => setPrompt(preset)}>
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="video-lab-panel">
            <p className="panel-section__label">
              {language === 'zh-CN' ? '生成参数' : language === 'es-ES' ? 'Parámetros' : 'Parameters'}
            </p>
            <div className="video-lab-controls">
              <label>
                <span>{text.aspectRatio}</span>
                <select value={aspectRatio} onChange={(event) => setAspectRatio(event.target.value as '16:9' | '1:1' | '9:16')}>
                  <option value="16:9">16:9</option>
                  <option value="1:1">1:1</option>
                  <option value="9:16">9:16</option>
                </select>
              </label>

              <label>
                <span>{text.duration}</span>
                <small>{text.durationHint}</small>
                <input
                  type="number"
                  value={duration}
                  min={28}
                  max={35}
                  step={1}
                  onChange={(event) => setDuration(event.target.value)}
                  placeholder={language === 'zh-CN' ? '例如 28、32、35' : language === 'es-ES' ? 'ej.: 28, 32, 35' : 'e.g. 28, 32, 35'}
                />
              </label>

              <label>
                <span>{text.resolution}</span>
                <select value={resolution} onChange={(event) => setResolution(event.target.value as '480p' | '720p' | '1080p')}>
                  <option value="480p">480p</option>
                  <option value="720p">720p</option>
                  <option value="1080p">1080p</option>
                </select>
              </label>
            </div>
          </div>

          <div className="video-lab-panel video-lab-panel--output">
            <p className="panel-section__label">
              {language === 'zh-CN' ? '输出预览' : language === 'es-ES' ? 'Vista previa' : 'Preview'}
            </p>
            {task?.outputUrl ? (
              <video src={task.outputUrl} controls className="video-lab-player" />
            ) : (
              <div className="video-lab-placeholder">{text.noOutput}</div>
            )}
            {task ? (
              <p className="video-lab-task-meta">
                {text.taskLabel}: {task.id} | {text.statusLabel}: {task.status} | {text.progressLabel}: {task.progress}%
              </p>
            ) : null}
          </div>
        </div>

        <footer className="settings-actions video-lab-actions">
          <p>{error ? `${text.errorPrefix}${error}` : statusText}</p>
          <div>
            <button type="button" className="primary-action" disabled={!canSubmit} onClick={submit}>
              {isRunning ? text.generatingBtn : text.generate}
            </button>
          </div>
        </footer>
      </section>
    </main>
  );
}
