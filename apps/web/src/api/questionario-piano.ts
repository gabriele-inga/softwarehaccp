/** F-153: bozza del piano dalle risposte al questionario. */
import { schemaEsitoQuestionario, type QuestionarioPiano } from '@haccp/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

export function useQuestionarioPiano(tenantId: string, versioneId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: QuestionarioPiano) =>
      api.post(
        `/t/${encodeURIComponent(tenantId)}/versioni/${encodeURIComponent(versioneId)}/questionario`,
        dati,
        schemaEsitoQuestionario,
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['t', tenantId, 'piani'] }),
  });
}
