import type {FormEvent, KeyboardEvent} from 'react';
import type {TraductionQuestion} from '../../content/loader.js';
import {
  Card,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  VolumeIcon,
  speakEnglish,
} from '../../ui';

export interface TraductionQuestionViewProps {
  question: TraductionQuestion;
  value: string;
  checkedResult: {correct: boolean} | null;
  onChange: (value: string) => void;
  onSubmit: () => void;
}

export function TraductionQuestionView({
  question,
  value,
  checkedResult,
  onChange,
  onSubmit,
}: TraductionQuestionViewProps) {
  const isEnToFr = question.direction === 'en_fr';
  const directionLabel = isEnToFr
    ? 'Anglais → Français'
    : 'Français → Anglais';
  const inputLabel = isEnToFr
    ? 'Ta traduction en français'
    : 'Ta traduction en anglais';
  const inputPlaceholder = isEnToFr
    ? 'Écris la traduction en français…'
    : 'Écris la traduction en anglais…';

  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      onSubmit();
    }
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col gap-gutter-xs">
        <p className="text-base font-bold text-accent-text">
          Traduis cette phrase
        </p>
        <p className="text-base font-semibold text-dim-text">
          Sens : {directionLabel}
        </p>
      </div>

      <Card variant="outlined" className="p-gutter-lg flex flex-col gap-gutter-md">
        <h1 className="text-2xl font-bold text-on-card leading-8 text-balance">
          {question.prompt}
        </h1>

        {isEnToFr && (question.audioText || question.prompt) && (
          <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
            <div className="flex items-center gap-gutter-sm">
              <button
                type="button"
                onClick={() =>
                  speakEnglish(question.audioText ?? question.prompt, {force: true})
                }
                aria-label="Écouter en anglais"
                title="Écouter"
                className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-brand-indigo text-accent-lime transition-transform duration-150 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime shrink-0"
              >
                <VolumeIcon className="w-6 h-6 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() =>
                  speakEnglish(question.audioText ?? question.prompt, {
                    slow: true,
                    force: true,
                  })
                }
                aria-label="Écouter lentement"
                title="Lent"
                className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-surface text-on-surface border border-border-interactive transition-transform duration-150 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime shrink-0"
              >
                <ClockIcon className="w-5 h-5 shrink-0" />
              </button>
            </div>

            {question.phonetic && (
              <span className="font-mono text-base text-dim-text">
                {question.phonetic}
              </span>
            )}
          </div>
        )}
      </Card>

      {question.hint && (
        <Card variant="base" className="p-gutter-md border border-border-interactive/40">
          <p className="text-base text-dim-text leading-6">
            <strong className="font-semibold text-on-card">Indice : </strong>
            {question.hint}
          </p>
        </Card>
      )}

      <form onSubmit={handleFormSubmit} className="flex flex-col gap-gutter-sm">
        <label
          htmlFor={`traduction-input-${question.id}`}
          className="text-base font-medium text-dim-text"
        >
          {inputLabel}
        </label>
        <textarea
          id={`traduction-input-${question.id}`}
          rows={2}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          disabled={Boolean(checkedResult)}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={inputPlaceholder}
          className={[
            'w-full min-h-[64px] px-gutter-lg py-gutter-md rounded-lg text-base leading-6 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-lime resize-none',
            checkedResult
              ? checkedResult.correct
                ? 'bg-success-surface text-on-success-surface border-2 border-success'
                : 'bg-error-surface text-on-error-surface border-2 border-error'
              : 'bg-card text-on-card placeholder:text-dim-text border border-border-interactive focus:border-accent-lime',
          ].join(' ')}
        />
        {checkedResult && (
          <div
            className={[
              'inline-flex items-center gap-gutter-xs font-bold text-base',
              checkedResult.correct ? 'text-success' : 'text-error',
            ].join(' ')}
          >
            {checkedResult.correct ? (
              <CheckIcon className="w-5 h-5 shrink-0" />
            ) : (
              <CloseIcon className="w-5 h-5 shrink-0" />
            )}
            <span>{checkedResult.correct ? 'Correct' : 'Incorrect'}</span>
          </div>
        )}
      </form>
    </div>
  );
}
