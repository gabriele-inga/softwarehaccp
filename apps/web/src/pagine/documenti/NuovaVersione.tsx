import { Pulsante } from '@haccp/ui';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNuovaVersione } from '../../api/documenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';

/** F-056: carica una nuova versione dello stesso documento (file, note, nuova scadenza). */
export function NuovaVersione({
  tenantId,
  documentoId,
  sedeId,
  conApprovazione,
  onFatto,
  onAnnulla,
}: {
  tenantId: string;
  documentoId: string;
  sedeId: string | null;
  conApprovazione: boolean;
  onFatto: (stato: 'bozza' | 'approvata' | 'rifiutata') => void;
  onAnnulla: () => void;
}) {
  const { t } = useTranslation('documenti');
  const salva = useNuovaVersione(tenantId, documentoId, sedeId);
  const idFile = useId();
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [scadenza, setScadenza] = useState('');
  const [tentato, setTentato] = useState(false);

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!file) return;
    salva.mutate(
      {
        file,
        note: note.trim() || null,
        ...(scadenza ? { scadenza } : {}),
      },
      {
        onSuccess: (v) => {
          onFatto(v.stato);
        },
      },
    );
  }

  return (
    <section
      className="flex flex-col gap-3 rounded-lg border-2 border-primario bg-white p-4"
      aria-label={t('nuovaVersione')}
    >
      <h2 className="text-lg font-semibold">{t('nuovaVersione')}</h2>
      <p className="text-sm text-neutro-700">{t('spiegazioneVersione')}</p>
      {conApprovazione ? (
        <p className="rounded-md bg-stato-attenzione-sfondo p-3 text-sm">
          {t('spiegazioneApprovazione')}
        </p>
      ) : null}
      <form noValidate onSubmit={invia} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor={idFile} className="font-medium">
            {t('file')}
          </label>
          <input
            id={idFile}
            type="file"
            accept="application/pdf,image/*"
            className="min-h-tocco"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
            }}
          />
          {tentato && !file ? (
            <p className="text-sm text-stato-critico">{t('obbligatorio')}</p>
          ) : null}
        </div>
        <Campo
          etichetta={t('nuovaScadenza')}
          type="date"
          value={scadenza}
          onChange={(e) => {
            setScadenza(e.target.value);
          }}
        />
        <Campo
          etichetta={t('note')}
          value={note}
          maxLength={1000}
          onChange={(e) => {
            setNote(e.target.value);
          }}
        />
        {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
        <InviaModulo
          inCorso={salva.isPending}
          testo={t('salvaVersione')}
          testoInCorso={t('caricamento')}
        />
        <Pulsante type="button" variante="fantasma" onClick={onAnnulla}>
          {t('annulla')}
        </Pulsante>
      </form>
    </section>
  );
}
