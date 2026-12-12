import { Avviso, Pulsante } from '@haccp/ui';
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
      className="flex flex-col gap-3 rounded-lg border-2 border-accento bg-superficie p-4 shadow-scheda"
      aria-label={t('nuovaVersione')}
    >
      <h2 className="text-titolo-sezione">{t('nuovaVersione')}</h2>
      <p className="text-sm text-neutro-600">{t('spiegazioneVersione')}</p>
      {conApprovazione ? (
        <Avviso tono="attenzione">
          <p>{t('spiegazioneApprovazione')}</p>
        </Avviso>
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
            <p className="text-sm text-tono-critico">{t('obbligatorio')}</p>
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
