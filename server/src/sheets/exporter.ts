import type { AnswerSlot, CellWrite, Question, Submission } from '@quiz/shared';

export function buildExportWrites(
  slots: AnswerSlot[],
  questions: Question[],
  winners: Map<string, Submission>,
): CellWrite[] {
  const questionIds = new Set(questions.map((question) => question.id));
  return slots
    .filter((slot) => questionIds.has(slot.questionId) && winners.has(slot.questionId))
    .map((slot) => {
      const winner = winners.get(slot.questionId)!;
      return {
        sheetTitle: slot.sheetTitle,
        a1: slot.a1,
        value: `${slot.prefix}${winner.answers[slot.subNo - 1] ?? ''}`,
      };
    })
    .sort((a, b) => {
      const slotA = slots.find((slot) => slot.sheetTitle === a.sheetTitle && slot.a1 === a.a1)!;
      const slotB = slots.find((slot) => slot.sheetTitle === b.sheetTitle && slot.a1 === b.a1)!;
      return slotA.sheetTitle.localeCompare(slotB.sheetTitle) || slotA.row - slotB.row || slotA.col - slotB.col;
    });
}

export function buildRestoreWrites(slots: AnswerSlot[]): CellWrite[] {
  return slots.map((slot) => ({
    sheetTitle: slot.sheetTitle,
    a1: slot.a1,
    value: slot.originalValue,
  }));
}
