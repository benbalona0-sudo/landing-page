import type {QcmQuestion} from '../../content/loader.js';
import {
  Card,
  ClockIcon,
  SelectableCard,
  VolumeIcon,
  playSelectSound,
  speakEnglish,
} from '../../ui';

export interface QcmQuestionViewProps {
  question: QcmQuestion;
  choices: string[];
  selectedIndex: number | null;
  checkedResult: {correct: boolean; correctIndex?: number} | null;
  onSelect: (index: number) => void;
}

function shouldRevealEnglishAudio(question: QcmQuestion): boolean {
  if (!question.audioText) {
    return false;
  }
  if (question.direction === 'fr_en') {
    return false;
  }
  const lower = question.question.toLowerCase();
  if (lower.startsWith('comment dit-on') || lower.startsWith('écris')) {
    return false;
  }
  return true;
}

export function QcmQuestionView({
  question,
  choices,
  selectedIndex,
  checkedResult,
  onSelect,
}: QcmQuestionViewProps) {
  const revealAudio = shouldRevealEnglishAudio(question);
  const exampleText = question.exampleEn ?? question.example_en;

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col gap-gutter-sm">
        <p className="text-base font-bold text-accent-text">
          Choisis la bonne réponse
        </p>
        <h1 className="text-2xl font-bold text-on-surface leading-8 text-balance">
          {question.question}
        </h1>
      </div>

      {revealAudio && question.audioText && (
        <Card variant="outlined" className="flex flex-col gap-gutter-sm p-gutter-md">
          <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <button
                type="button"
                onClick={() => speakEnglish(question.audioText ?? '', {force: true})}
                aria-label="Écouter la prononciation anglaise"
                title="Écouter"
                className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-brand-indigo text-accent-lime transition-transform duration-150 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime shrink-0"
              >
                <VolumeIcon className="w-6 h-6 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() =>
                  speakEnglish(question.audioText ?? '', {slow: true, force: true})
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

          {exampleText && (
            <p className="text-base text-on-card italic leading-6">
              « {exampleText} »
            </p>
          )}
        </Card>
      )}

      {question.hint && (
        <Card variant="base" className="p-gutter-md border border-border-interactive/40">
          <p className="text-base text-dim-text leading-6">
            <strong className="font-semibold text-on-card">Indice : </strong>
            {question.hint}
          </p>
        </Card>
      )}

      <div
        className="flex flex-col gap-gutter-md"
        role="radiogroup"
        aria-label="Choix de réponse"
      >
        {choices.map((choice, idx) => {
          if (!checkedResult) {
            return (
              <SelectableCard
                key={`${question.id}-${idx}`}
                mode="radio"
                title={choice}
                selected={selectedIndex === idx}
                onClick={() => {
                  playSelectSound();
                  if (!revealAudio && /^[A-Za-z]/.test(choice)) {
                    speakEnglish(choice);
                  }
                  onSelect(idx);
                }}
              />
            );
          }

          const isRightChoice = idx === checkedResult.correctIndex;
          const isChosenWrong = idx === selectedIndex && !checkedResult.correct;

          if (isRightChoice) {
            return (
              <SelectableCard
                key={`${question.id}-${idx}`}
                mode="correct"
                selected={selectedIndex === idx}
                feedbackLabel={checkedResult.correct ? 'Correct' : 'Bonne réponse'}
                title={choice}
              />
            );
          }

          if (isChosenWrong) {
            return (
              <SelectableCard
                key={`${question.id}-${idx}`}
                mode="wrong"
                selected
                feedbackLabel="Pas tout à fait"
                title={choice}
              />
            );
          }

          return (
            <SelectableCard
              key={`${question.id}-${idx}`}
              mode="radio"
              selected={false}
              disabled
              title={choice}
            />
          );
        })}
      </div>
    </div>
  );
}
