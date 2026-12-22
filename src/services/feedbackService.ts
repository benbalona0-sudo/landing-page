import {getReportQueue, removeReport} from '../data/reportQueueStore';
import {isSupabaseConfigured, supabase} from '../lib/supabase';

function buildFeedbackMessage(reasons: string[], details: string): string {
  const cleanReasons = reasons
    .map((r) => r.trim())
    .filter((r) => r.length > 0)
    .join(', ');
  const cleanDetails = details.trim();
  const combined =
    cleanReasons && cleanDetails
      ? `${cleanReasons} — ${cleanDetails}`
      : cleanDetails || cleanReasons || 'Erreur signalée';
  return combined.slice(0, 500);
}

export async function submitQuestionFeedback(input: {
  userId: string;
  questionId: string;
  reasons: string[];
  details: string;
}): Promise<{ok: boolean; error?: string}> {
  if (!isSupabaseConfigured || !supabase) {
    return {ok: false, error: 'Serveur Supabase non configuré.'};
  }
  const cleanQuestionId = input.questionId.trim().slice(0, 120);
  if (!cleanQuestionId) {
    return {ok: false, error: 'Identifiant de question manquant.'};
  }
  const message = buildFeedbackMessage(input.reasons, input.details);

  try {
    const {error} = await supabase.from('feedback_errors').insert({
      user_id: input.userId,
      question_id: cleanQuestionId,
      message,
    });
    if (error) {
      return {ok: false, error: error.message};
    }
    return {ok: true};
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Erreur réseau.',
    };
  }
}

export async function flushQueuedReports(userId: string): Promise<number> {
  if (!isSupabaseConfigured || !supabase) {
    return 0;
  }
  const queue = getReportQueue();
  if (queue.length === 0) {
    return 0;
  }
  let sent = 0;
  for (const item of queue) {
    const res = await submitQuestionFeedback({
      userId,
      questionId: item.questionId,
      reasons: item.reasons,
      details: item.details,
    });
    if (res.ok) {
      removeReport(item.id);
      sent += 1;
    }
  }
  return sent;
}
