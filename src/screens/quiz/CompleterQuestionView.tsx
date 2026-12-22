import type {FormEvent} from 'react';
import type {CompleterQuestion} from '../../content/loader.js';
import {Card, CheckIcon, CloseIcon} from '../../ui';

export interface CompleterQuestionViewProps {
  question: CompleterQuestion;
  value: string;
  checkedResult: {correct: boolean} | null;
  onChange: (value: string) => void;
  onSubmit: () => void;
}

export function CompleterQuestionView({
  question,
  value,
  checkedResult,
  onChange,
  onSubmit,
}: CompleterQuestionViewProps) {
  const parts = question.sentence.split('___');
  const trimmedValue = value.trim();

  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col gap-gutter-sm">
        <p className="text-base font-bold text-accent-text">
          Complète la phrase
        </p>

        <Card variant="outlined" className="p-gutter-lg">
          <h1 className="text-xl font-bold text-on-card leading-8 text-pretty">
            {parts.map((part, idx) => (
              <span key={idx}>
                {part}
                {idx < parts.length - 1 && (
                  <span
                    className={[
                      'inline-block min-w-[72px] mx-1 px-2 py-0.5 rounded-md border-b-2 text-center align-baseline',
                      checkedResult
                        ? checkedResult.correct
                          ? 'bg-success-surface text-on-success-surface border-success'
                          : 'bg-error-surface text-on-error-surface border-error'
                        : trimmedValue.length > 0
                          ? 'bg-brand-indigo text-accent-lime border-accent-lime'
                          : 'bg-surface text-dim-text border-border-interactive',
                    ].join(' ')}
                  >
                    {trimmedValue.length > 0 ? trimmedValue : '___'}
                  </span>
                )}
              </span>
            ))}
          </h1>
        </Card>
      </div>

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
          htmlFor={`completer-input-${question.id}`}
          className="text-base font-medium text-dim-text"
        >
          Mot ou valeur manquante
        </label>
        <input
          id={`completer-input-${question.id}`}
          type="text"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          disabled={Boolean(checkedResult)}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Écris le mot manquant…"
          className={[
            'w-full min-h-[56px] px-gutter-lg py-gutter-md rounded-lg text-base leading-6 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-lime',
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
