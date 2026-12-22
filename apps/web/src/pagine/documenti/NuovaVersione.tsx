import { Avviso } from '@haccp/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNuovaVersione } from '../../api/documenti.js';
import { useInvioUnico } from '../../api/invio-unico.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { CampoFileDocumento, fileDocumentoValido } from './comune.js';

/**
 * F-056: carica una nuova versione dello stesso documento (file, note, nuova scadenza). F-270: nel
 * pannello laterale.
 */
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
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [scadenza, setScadenza] = useState('');
  const [tentato, setTentato] = useState(false);
  // F-401: un solo invio per tocco ripetuto; stesso id nei nuovi tentativi (nessuna versione doppia).
  const invio = useInvioUnico();
  const [id] = useState(() => crypto.randomUUID());

  function invia() {
    setTentato(true);
    if (!fileDocumentoValido(file)) return;
    void invio(async () => {
      const v = await salva.mutateAsync({
        id,
        file,
        note: note.trim() || null,
        ...(scadenza ? { scadenza } : {}),
      });
      onFatto(v.stato);
    });
  }

  return (
    <PannelloModulo
      titolo={t('nuovaVersione')}
      descrizione={t('spiegazioneVersione')}
      onChiudi={onAnnulla}
      onInvia={invia}
      azione={t('salvaVersione')}
      azioneInCorso={t('caricamento')}
      inCorso={salva.isPending}
      avviso={salva.error ? <AvvisoErrore errore={salva.error} /> : null}
    >
      {conApprovazione ? (
        <Avviso tono="attenzione">
          <p>{t('spiegazioneApprovazione')}</p>
        </Avviso>
      ) : null}
      <CampoFileDocumento file={file} tentato={tentato} onFile={setFile} />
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
    </PannelloModulo>
  );
}
