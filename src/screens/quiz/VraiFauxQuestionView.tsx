import type {VraiFauxQuestion} from '../../content/loader.js';
import {
  Card,
  ClockIcon,
  SelectableCard,
  VolumeIcon,
  playSelectSound,
  speakEnglish,
} from '../../ui';

export interface VraiFauxQuestionViewProps {
  question: VraiFauxQuestion;
  selectedAnswer: boolean | null;
  checkedResult: {correct: boolean} | null;
  onSelect: (value: boolean) => void;
}

const OPTIONS: ReadonlyArray<{value: boolean; label: string}> = [
  {value: true, label: 'Vrai'},
  {value: false, label: 'Faux'},
];

export function VraiFauxQuestionView({
  question,
  selectedAnswer,
  checkedResult,
  onSelect,
}: VraiFauxQuestionViewProps) {
  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col gap-gutter-sm">
        <p className="text-base font-bold text-accent-text">Vrai ou faux ?</p>
        <Card variant="outlined" className="p-gutter-lg flex flex-col gap-gutter-md">
          <h1 className="text-2xl font-bold text-on-card leading-8 text-balance">
            {question.statement}
          </h1>

          {question.audioText && (
            <div className="flex items-center gap-gutter-sm flex-wrap">
              <button
                type="button"
                onClick={() => speakEnglish(question.audioText ?? '', {force: true})}
                aria-label="Écouter le terme en anglais"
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
          )}
        </Card>
      </div>

      <div
        className="grid grid-cols-2 gap-gutter-md"
        role="radiogroup"
        aria-label="Vrai ou faux"
      >
        {OPTIONS.map((opt) => {
          const isSelected = selectedAnswer === opt.value;

          if (!checkedResult) {
            return (
              <SelectableCard
                key={String(opt.value)}
                mode="radio"
                title={opt.label}
                selected={isSelected}
                onClick={() => {
                  playSelectSound();
                  onSelect(opt.value);
                }}
              />
            );
          }

          const isRightChoice = opt.value === question.answer;
          const isChosenWrong = isSelected && !checkedResult.correct;

          if (isRightChoice) {
            return (
              <SelectableCard
                key={String(opt.value)}
                mode="correct"
                selected={isSelected}
                feedbackLabel={checkedResult.correct ? 'Correct' : 'Bonne réponse'}
                title={opt.label}
              />
            );
          }

          if (isChosenWrong) {
            return (
              <SelectableCard
                key={String(opt.value)}
                mode="wrong"
                selected
                feedbackLabel="Faux"
                title={opt.label}
              />
            );
          }

          return (
            <SelectableCard
              key={String(opt.value)}
              mode="radio"
              selected={false}
              disabled
              title={opt.label}
            />
          );
        })}
      </div>
    </div>
  );
}
