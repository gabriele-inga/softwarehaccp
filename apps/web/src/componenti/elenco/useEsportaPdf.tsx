import type { RichiestaExport } from '@haccp/shared';
import { Avviso } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { queryEsportazione, urlEsportazione, useRichiediExport } from '../../api/export.js';
import { AvvisoErrore } from '../AvvisoErrore.js';
import { ApriFile } from '../anteprima/ApriFile.js';
import { sorgenteUrl } from '../anteprima/sorgenti.js';

/**
 * F-270: un PDF preparato dal worker chiesto da un'icona della barra strumenti o dal menu di una
 * riga. È `ScaricaPdf` (F-165) diviso in due: `chiedi` va nell'`Azione`, `esito` sotto la barra
 * («in preparazione», poi «Apri il PDF»), così l'icona non si allarga mentre si aspetta.
 */
export function useEsportaPdf(tenantId: string): {
  /** Chiede il PDF; `nome` è il titolo con cui si apre («Scheda allergeni di Carta estiva»). */
  chiedi: (richiesta: RichiestaExport, nome: string) => void;
  inCorso: boolean;
  esito: ReactNode;
} {
  const { t } = useTranslation('moduli');
  const richiedi = useRichiediExport(tenantId);
  const [nome, setNome] = useState('');
  const id = richiedi.data?.id;
  const stato = useQuery({ ...queryEsportazione(tenantId, id ?? ''), enabled: id !== undefined });
  const e = stato.data;
  const inCorso =
    richiedi.isPending ||
    (id !== undefined && (!e || e.stato === 'in_coda' || e.stato === 'in_corso'));

  const esito = richiedi.error ? (
    <AvvisoErrore errore={richiedi.error} />
  ) : inCorso ? (
    <Avviso role="status">{t('inPreparazione')}</Avviso>
  ) : e?.stato === 'completato' && e.url ? (
    <Avviso tono="successo" role="status">
      <span className="flex flex-wrap items-center justify-between gap-x-3">
        <span className="min-w-0">{nome}</span>
        <ApriFile
          sorgente={sorgenteUrl(nome, () => urlEsportazione(tenantId, e.id))}
          className="min-h-tocco font-semibold underline underline-offset-2 md:min-h-0"
        >
          {t('apriPdf')}
        </ApriFile>
      </span>
    </Avviso>
  ) : e?.stato === 'errore' ? (
    <Avviso tono="critico" role="alert">
      {t('errore')}
    </Avviso>
  ) : null;

  return {
    chiedi: (richiesta, titolo) => {
      setNome(titolo);
      richiedi.mutate(richiesta);
    },
    inCorso,
    esito,
  };
}
