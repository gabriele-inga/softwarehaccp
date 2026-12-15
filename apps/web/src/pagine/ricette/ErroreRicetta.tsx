import { LIVELLI_MAX_RICETTA } from '@haccp/shared';
import { Avviso } from '@haccp/ui';
import { useTranslation } from 'react-i18next';
import { ErroreApi } from '../../api/errori.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';

/** Errori propri delle ricette con un messaggio specifico; gli altri come nel resto dell'app. */
export function ErroreRicetta({ errore, nomi }: { errore: unknown; nomi: Map<string, string> }) {
  const { t } = useTranslation('ricette');
  if (errore instanceof ErroreApi) {
    const d = (errore.dettagli ?? {}) as { percorso?: string[]; ricette?: { nome: string }[] };
    const testo =
      errore.codice === 'CICLO_RICETTA'
        ? t('errori.ciclo', {
            percorso: (d.percorso ?? []).map((id) => nomi.get(id) ?? '?').join(' → '),
          })
        : errore.codice === 'TROPPO_ANNIDATA'
          ? t('errori.troppoAnnidata', { n: LIVELLI_MAX_RICETTA })
          : errore.codice === 'RICETTA_IN_USO'
            ? t('errori.inUso', { elenco: (d.ricette ?? []).map((r) => r.nome).join(', ') })
            : errore.codice === 'INGREDIENTE_NON_VALIDO'
              ? t('errori.ingredienteNonValido')
              : errore.codice === 'NOME_DUPLICATO'
                ? t('errori.nomeDuplicato')
                : null;
    if (testo)
      return (
        <Avviso tono="critico" role="alert">
          <p>{testo}</p>
        </Avviso>
      );
  }
  return <AvvisoErrore errore={errore} />;
}
