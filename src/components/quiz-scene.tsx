'use client';

import { useCallback, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type { QuizQuestion, QuizResult, QuizAnswer } from '@/lib/types';

interface QuizSceneProps {
  questions: QuizQuestion[];
  locale: 'zh-CN' | 'en-US' | 'es-ES';
  onComplete?: (result: QuizResult) => void;
  onExit?: () => void;
}

const LABELS = {
  'zh-CN': {
    title: '互动测验',
    submit: '提交答案',
    next: '下一题',
    prev: '上一题',
    restart: '重新测验',
    exit: '退出测验',
    progress: '进度',
    score: '得分',
    correct: '正确',
    incorrect: '错误',
    explanation: '解析',
    shortPlaceholder: '请输入答案...',
    resultTitle: '测验结果',
    resultFeedback: '反馈',
    pointsEarned: '获得分数',
    questionLabel: '题',
    feedbackExcellent: '太棒了！回答得非常出色！',
    feedbackGood: '做得不错！继续加油！',
    feedbackRetry: '没关系，继续学习，下次会更好的！',
  },
  'en-US': {
    title: 'Interactive Quiz',
    submit: 'Submit Answer',
    next: 'Next',
    prev: 'Previous',
    restart: 'Restart Quiz',
    exit: 'Exit Quiz',
    progress: 'Progress',
    score: 'Score',
    correct: 'Correct',
    incorrect: 'Incorrect',
    explanation: 'Explanation',
    shortPlaceholder: 'Type your answer...',
    resultTitle: 'Quiz Results',
    resultFeedback: 'Feedback',
    pointsEarned: 'Points Earned',
    questionLabel: 'Question',
    feedbackExcellent: 'Excellent work! You nailed it!',
    feedbackGood: 'Good job! Keep it up!',
    feedbackRetry: 'Keep learning — you will get it next time!',
  },
  'es-ES': {
    title: 'Cuestionario Interactivo',
    submit: 'Enviar Respuesta',
    next: 'Siguiente',
    prev: 'Anterior',
    restart: 'Reiniciar Cuestionario',
    exit: 'Salir',
    progress: 'Progreso',
    score: 'Puntuacion',
    correct: 'Correcto',
    incorrect: 'Incorrecto',
    explanation: 'Explicacion',
    shortPlaceholder: 'Escribe tu respuesta...',
    resultTitle: 'Resultados del Cuestionario',
    resultFeedback: 'Retroalimentacion',
    pointsEarned: 'Puntos Obtenidos',
    questionLabel: 'Pregunta',
    feedbackExcellent: 'Excelente! Lo hiciste genial!',
    feedbackGood: 'Buen trabajo! Sigue adelante!',
    feedbackRetry: 'Sigue aprendiendo, lo conseguiras la proxima vez!',
  },
};

function gradeAnswer(question: QuizQuestion, answer: string | string[]): boolean {
  if (question.type === 'single-choice') {
    return answer === question.correctAnswer;
  }
  if (question.type === 'multiple-choice') {
    const selected = Array.isArray(answer) ? answer.sort() : [];
    const correct = Array.isArray(question.correctAnswer) ? question.correctAnswer.sort() : [];
    return selected.length === correct.length && selected.every((v, i) => v === correct[i]);
  }
  // Short answer: case-insensitive trim comparison
  const a = String(answer).trim().toLowerCase();
  const c = String(question.correctAnswer).trim().toLowerCase();
  return a === c;
}

export function QuizScene({ questions, locale, onComplete, onExit }: QuizSceneProps) {
  const labels = LABELS[locale] ?? LABELS['en-US'];
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [submitted, setSubmitted] = useState<Record<string, boolean>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [showExplanation, setShowExplanation] = useState<Record<string, boolean>>({});

  const currentQuestion = questions[currentIndex];
  const totalPoints = questions.reduce((s, q) => s + q.points, 0);
  const currentAnswer = answers[currentQuestion.id];

  const handleSingleSelect = useCallback((option: string) => {
    if (submitted[currentQuestion.id]) return;
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: option }));
  }, [submitted, currentQuestion]);

  const handleMultiToggle = useCallback((option: string) => {
    if (submitted[currentQuestion.id]) return;
    setAnswers((prev) => {
      const existing = (prev[currentQuestion.id] as string[] | undefined) ?? [];
      const isSelected = existing.includes(option);
      return {
        ...prev,
        [currentQuestion.id]: isSelected
          ? (existing as string[]).filter((o) => o !== option)
          : [...existing, option],
      };
    });
  }, [submitted, currentQuestion]);

  const handleShortChange = useCallback((value: string) => {
    if (submitted[currentQuestion.id]) return;
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: value }));
  }, [submitted, currentQuestion]);

  const handleSubmit = useCallback(() => {
    if (!currentAnswer) return;
    setSubmitted((prev) => ({ ...prev, [currentQuestion.id]: true }));
    setShowExplanation((prev) => ({ ...prev, [currentQuestion.id]: true }));
  }, [currentAnswer, currentQuestion]);

  const handleNext = useCallback(() => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex((i) => i + 1);
    } else {
      // Calculate final result
      const answerResults: QuizAnswer[] = questions.map((q) => {
        const userAnswer = answers[q.id];
        const isCorrect = gradeAnswer(q, userAnswer ?? '');
        return {
          questionId: q.id,
          answer: userAnswer ?? '',
          isCorrect,
          pointsEarned: isCorrect ? q.points : 0,
        };
      });

      const score = answerResults.reduce((s, a) => s + (a.pointsEarned ?? 0), 0);
      const percentage = totalPoints > 0 ? Math.round((score / totalPoints) * 100) : 0;

      let feedback: string;
      if (percentage >= 90) feedback = labels.feedbackExcellent;
      else if (percentage >= 60) feedback = labels.feedbackGood;
      else feedback = labels.feedbackRetry;

      const quizResult: QuizResult = {
        score,
        totalPoints,
        percentage,
        answers: answerResults,
        feedback,
      };

      setResult(quizResult);
      onComplete?.(quizResult);
    }
  }, [currentIndex, questions, answers, totalPoints, labels, onComplete]);

  const handleRestart = useCallback(() => {
    setAnswers({});
    setSubmitted({});
    setShowExplanation({});
    setCurrentIndex(0);
    setResult(null);
  }, []);

  // Results screen
  if (result) {
    return (
      <div className="quiz-scene quiz-scene--result">
        <div className="quiz-result-card">
          <div className="quiz-result-card__score">
            <span className="quiz-result-card__percentage">{result.percentage}%</span>
            <span className="quiz-result-card__points">
              {result.score} / {result.totalPoints} {labels.pointsEarned}
            </span>
          </div>

          <div className="quiz-result-card__bar">
            <motion.div
              className="quiz-result-card__bar-fill"
              initial={{ width: 0 }}
              animate={{ width: `${result.percentage}%` }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
            />
          </div>

          <div className="quiz-result-card__feedback">
            <p>{result.feedback}</p>
          </div>

          <div className="quiz-result-card__summary">
            {result.answers.map((a, i) => (
              <div key={a.questionId} className={`quiz-result-row ${a.isCorrect ? 'quiz-result-row--correct' : 'quiz-result-row--wrong'}`}>
                <span className="quiz-result-row__num">{i + 1}</span>
                <span className="quiz-result-row__status">
                  {a.isCorrect ? labels.correct : labels.incorrect}
                </span>
                <span className="quiz-result-row__pts">
                  +{a.pointsEarned ?? 0}
                </span>
              </div>
            ))}
          </div>

          <div className="quiz-result-card__actions">
            <button className="quiz-btn quiz-btn--secondary" onClick={handleRestart}>
              {labels.restart}
            </button>
            {onExit && (
              <button className="quiz-btn quiz-btn--primary" onClick={onExit}>
                {labels.exit}
              </button>
            )}
          </div>
        </div>

        <style>{`
          .quiz-scene--result {
            display: flex;
            align-items: center;
            justify-content: center;
            height: 100%;
            padding: 20px;
          }

          .quiz-result-card {
            max-width: 560px;
            width: 100%;
            display: grid;
            gap: 20px;
            padding: 28px;
            border-radius: var(--radius-xl);
            border: 1px solid var(--line);
            background: var(--color-surface);
            box-shadow: var(--shadow-soft);
          }

          .quiz-result-card__score {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 6px;
            text-align: center;
          }

          .quiz-result-card__percentage {
            font-size: 56px;
            font-weight: 700;
            letter-spacing: -0.04em;
            color: var(--color-brand);
            line-height: 1;
          }

          .quiz-result-card__points {
            font-size: 14px;
            color: var(--color-text-secondary);
          }

          .quiz-result-card__bar {
            height: 10px;
            border-radius: 999px;
            background: var(--color-surface-tint);
            overflow: hidden;
          }

          .quiz-result-card__bar-fill {
            height: 100%;
            border-radius: 999px;
            background: var(--color-brand);
            box-shadow: 0 0 12px var(--brand-soft);
          }

          .quiz-result-card__feedback p {
            margin: 0;
            font-size: 15px;
            color: var(--color-text);
            text-align: center;
            line-height: 1.5;
          }

          .quiz-result-card__summary {
            display: grid;
            gap: 8px;
          }

          .quiz-result-row {
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 10px 14px;
            border-radius: var(--radius-md);
            border: 1px solid var(--line);
            background: var(--color-surface);
          }

          .quiz-result-row--correct {
            border-color: color-mix(in srgb, var(--color-success) 30%, transparent);
            background: var(--success-soft);
          }

          .quiz-result-row--wrong {
            border-color: color-mix(in srgb, var(--color-danger) 30%, transparent);
            background: var(--danger-soft);
          }

          .quiz-result-row__num {
            width: 28px;
            height: 28px;
            border-radius: 999px;
            display: grid;
            place-items: center;
            font-size: 12px;
            font-weight: 700;
            background: var(--color-surface-tint);
            color: var(--color-text-secondary);
          }

          .quiz-result-row__status {
            flex: 1;
            font-size: 13px;
            font-weight: 600;
          }

          .quiz-result-row--correct .quiz-result-row__status {
            color: var(--color-success);
          }

          .quiz-result-row--wrong .quiz-result-row__status {
            color: var(--color-danger);
          }

          .quiz-result-row__pts {
            font-size: 13px;
            font-weight: 600;
            color: var(--color-text-secondary);
          }

          .quiz-result-card__actions {
            display: flex;
            gap: 12px;
            justify-content: center;
          }
        `}</style>
      </div>
    );
  }

  return (
    <div className="quiz-scene">
      {/* Progress bar */}
      <div className="quiz-scene__progress">
        <span>{labels.progress}: {currentIndex + 1} / {questions.length}</span>
        <div className="quiz-scene__progress-bar">
          <div
            className="quiz-scene__progress-fill"
            style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
          />
        </div>
      </div>

      {/* Question card */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentQuestion.id}
          className="quiz-question-card"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.2 }}
        >
          <div className="quiz-question-card__header">
            <span className="quiz-question-card__badge">
              {labels.questionLabel} {currentIndex + 1}
            </span>
            <span className="quiz-question-card__type">
              {currentQuestion.type === 'single-choice'
                ? (locale === 'zh-CN' ? '单选题' : locale === 'es-ES' ? 'Opcion Unica' : 'Single Choice')
                : currentQuestion.type === 'multiple-choice'
                ? (locale === 'zh-CN' ? '多选题' : locale === 'es-ES' ? 'Opcion Multiple' : 'Multiple Choice')
                : (locale === 'zh-CN' ? '简答题' : locale === 'es-ES' ? 'Respuesta Corta' : 'Short Answer')}
            </span>
            <span className="quiz-question-card__points">{currentQuestion.points} pts</span>
          </div>

          <h3 className="quiz-question-card__question">{currentQuestion.question}</h3>

          {/* Options for single/multiple choice */}
          {currentQuestion.options && (
            <div className="quiz-options">
              {currentQuestion.options.map((option, i) => {
                const isSelected = currentQuestion.type === 'single-choice'
                  ? currentAnswer === option
                  : (currentAnswer as string[] | undefined)?.includes(option);

                const isSubmitted = submitted[currentQuestion.id];
                const isCorrectOption = option === currentQuestion.correctAnswer ||
                  (Array.isArray(currentQuestion.correctAnswer) && currentQuestion.correctAnswer.includes(option));

                let optionClass = 'quiz-option';
                if (isSelected) optionClass += ' quiz-option--selected';
                if (isSubmitted) {
                  if (isCorrectOption) optionClass += ' quiz-option--correct';
                  else if (isSelected && !isCorrectOption) optionClass += ' quiz-option--wrong';
                }

                return (
                  <button
                    key={i}
                    className={optionClass}
                    onClick={() =>
                      currentQuestion.type === 'single-choice'
                        ? handleSingleSelect(option)
                        : handleMultiToggle(option)
                    }
                    disabled={!!isSubmitted}
                    type="button"
                  >
                    <span className="quiz-option__marker">{String.fromCharCode(65 + i)}</span>
                    <span className="quiz-option__text">{option}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Short answer */}
          {currentQuestion.type === 'short-answer' && (
            <div className="quiz-short-answer">
              <textarea
                className="quiz-short-answer__input"
                value={(currentAnswer as string) ?? ''}
                onChange={(e) => handleShortChange(e.target.value)}
                placeholder={labels.shortPlaceholder}
                aria-label={`${labels.questionLabel}: ${currentQuestion.question}`}
                disabled={!!submitted[currentQuestion.id]}
                rows={3}
              />
            </div>
          )}

          {/* Explanation */}
          {showExplanation[currentQuestion.id] && currentQuestion.explanation && (
            <motion.div
              className="quiz-explanation"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <strong>{labels.explanation}</strong>
              <p>{currentQuestion.explanation}</p>
            </motion.div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Navigation */}
      <div className="quiz-scene__nav">
        <button
          className="quiz-btn quiz-btn--ghost"
          onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
          disabled={currentIndex === 0}
          type="button"
        >
          {labels.prev}
        </button>

        <div className="quiz-scene__dots">
          {questions.map((_, i) => (
            <button
              key={i}
              className={`quiz-dot ${i === currentIndex ? 'quiz-dot--active' : ''} ${submitted[questions[i].id] ? 'quiz-dot--done' : ''}`}
              onClick={() => setCurrentIndex(i)}
              type="button"
              aria-label={`${labels.questionLabel} ${i + 1}`}
            />
          ))}
        </div>

        {submitted[currentQuestion.id] ? (
          <button className="quiz-btn quiz-btn--primary" onClick={handleNext} type="button">
            {currentIndex < questions.length - 1 ? labels.next : labels.submit}
          </button>
        ) : (
          <button
            className="quiz-btn quiz-btn--primary"
            onClick={handleSubmit}
            disabled={!currentAnswer}
            type="button"
          >
            {labels.submit}
          </button>
        )}
      </div>

      <style>{`
        .quiz-scene {
          display: flex;
          flex-direction: column;
          gap: 16px;
          height: 100%;
          padding: 16px;
        }

        .quiz-scene__progress {
          display: flex;
          align-items: center;
          gap: 12px;
          font-size: 12px;
          color: var(--color-text-secondary);
          font-weight: 500;
        }

        .quiz-scene__progress-bar {
          flex: 1;
          height: 5px;
          border-radius: 999px;
          background: var(--color-surface-tint);
          overflow: hidden;
        }

        .quiz-scene__progress-fill {
          height: 100%;
          border-radius: 999px;
          background: var(--color-brand);
          transition: width 0.3s ease;
        }

        .quiz-question-card {
          flex: 1;
          min-height: 0;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 16px;
          padding: 20px;
          border-radius: var(--radius-xl);
          border: 1px solid var(--line);
          background: var(--color-surface);
          box-shadow: var(--shadow-card);
        }

        .quiz-question-card__header {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .quiz-question-card__badge {
          padding: 4px 10px;
          border-radius: 999px;
          background: var(--brand-soft);
          color: var(--brand);
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.06em;
          text-transform: uppercase;
        }

        .quiz-question-card__type {
          padding: 4px 10px;
          border-radius: 999px;
          border: 1px solid var(--line);
          background: var(--color-surface);
          color: var(--color-text-secondary);
          font-size: 11px;
          font-weight: 500;
        }

        .quiz-question-card__points {
          margin-left: auto;
          font-size: 12px;
          font-weight: 600;
          color: var(--color-text-secondary);
        }

        .quiz-question-card__question {
          margin: 0;
          font-size: 16px;
          font-weight: 600;
          color: var(--color-text);
          line-height: 1.5;
        }

        .quiz-options {
          display: grid;
          gap: 8px;
        }

        .quiz-option {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 12px 14px;
          border-radius: var(--radius-lg);
          border: 1.5px solid var(--line);
          background: var(--color-surface);
          color: var(--color-text);
          font-size: 14px;
          cursor: pointer;
          text-align: left;
          transition: border-color var(--motion-fast) ease,
                      background var(--motion-fast) ease;
        }

        .quiz-option:hover:not(:disabled) {
          border-color: var(--brand);
          background: var(--brand-soft);
        }

        .quiz-option:disabled {
          cursor: default;
        }

        .quiz-option--selected:not(:disabled) {
          border-color: var(--brand);
          background: var(--brand-soft);
        }

        .quiz-option--correct {
          border-color: var(--color-success) !important;
          background: var(--success-soft) !important;
        }

        .quiz-option--wrong {
          border-color: var(--color-danger) !important;
          background: var(--danger-soft) !important;
        }

        .quiz-option__marker {
          width: 28px;
          height: 28px;
          border-radius: 999px;
          display: grid;
          place-items: center;
          border: 1.5px solid currentColor;
          font-size: 12px;
          font-weight: 700;
          flex-shrink: 0;
        }

        .quiz-option__text {
          flex: 1;
        }

        .quiz-short-answer__input {
          width: 100%;
          padding: 12px 14px;
          border-radius: var(--radius-lg);
          border: 1.5px solid var(--line);
          background: var(--color-surface);
          color: var(--color-text);
          font-size: 14px;
          font-family: inherit;
          resize: none;
          transition: border-color var(--motion-fast) ease;
        }

        .quiz-short-answer__input:focus {
          outline: none;
          border-color: var(--brand);
          box-shadow: 0 0 0 3px var(--brand-soft);
        }

        .quiz-explanation {
          padding: 12px 14px;
          border-radius: var(--radius-md);
          border: 1px solid var(--line);
          background: var(--color-surface-tint);
        }

        .quiz-explanation strong {
          display: block;
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.08em;
          color: var(--color-brand);
          margin-bottom: 6px;
        }

        .quiz-explanation p {
          margin: 0;
          font-size: 13px;
          color: var(--color-text-secondary);
          line-height: 1.5;
        }

        .quiz-scene__nav {
          display: flex;
          align-items: center;
          gap: 12px;
          justify-content: space-between;
          flex-shrink: 0;
        }

        .quiz-scene__dots {
          display: flex;
          gap: 6px;
        }

        .quiz-dot {
          width: 8px;
          height: 8px;
          border-radius: 999px;
          border: none;
          background: var(--color-surface-tint);
          cursor: pointer;
          padding: 0;
          transition: width var(--motion-base) ease,
                      background var(--motion-base) ease;
        }

        .quiz-dot--active {
          width: 20px;
          background: var(--brand);
        }

        .quiz-dot--done {
          background: var(--color-success);
        }

        .quiz-btn {
          min-height: 38px;
          padding: 8px 18px;
          border-radius: 999px;
          border: 1.5px solid var(--line);
          background: var(--color-surface);
          color: var(--color-text);
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          transition: border-color var(--motion-fast) ease,
                      color var(--motion-fast) ease;
          white-space: nowrap;
        }

        .quiz-btn:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }

        .quiz-btn--primary {
          border-color: var(--brand);
          background: var(--brand);
          color: #fff;
        }

        .quiz-btn--primary:hover:not(:disabled) {
          border-color: var(--brand-press);
          background: var(--brand-press);
        }

        .quiz-btn--secondary {
          border-color: var(--brand);
          color: var(--brand);
        }

        .quiz-btn--secondary:hover:not(:disabled) {
          background: var(--brand-soft);
        }

        .quiz-btn--ghost:hover:not(:disabled) {
          border-color: var(--color-text-secondary);
          color: var(--color-text);
        }

        .quiz-btn--primary.quiz-btn--ghost {
          border: none;
          background: transparent;
        }

        .quiz-btn--primary.quiz-btn--ghost:hover:not(:disabled) {
          background: var(--color-surface-tint);
        }

        .quiz-scene__dots {
          flex: 1;
          justify-content: center;
        }
      `}</style>
    </div>
  );
}
