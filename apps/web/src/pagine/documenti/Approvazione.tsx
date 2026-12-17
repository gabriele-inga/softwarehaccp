import type { VersioneDocumento } from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useEsitoVersione } from '../../api/documenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Firma } from '../../componenti/Firma.js';

/**
 * F-058: approvazione o rifiuto (con nota obbligatoria) di una versione in bozza, con la firma
 * elettronica semplice di chi decide.
 */
export function Approvazione({
  tenantId,
  documentoId,
  titolo,
  sedeId,
  versione,
}: {
  tenantId: string;
  documentoId: string;
  titolo: string;
  sedeId: string | null;
  versione: VersioneDocumento;
}) {
  const { t } = useTranslation('documenti');
  const esito = useEsitoVersione(tenantId, documentoId);
  const [scelta, setScelta] = useState<'approvata' | 'rifiutata' | null>(null);
  const [nota, setNota] = useState('');
  const [firmare, setFirmare] = useState(false);

  if (scelta === null) {
    return (
      <div className="flex flex-wrap gap-2">
        <Pulsante
          onClick={() => {
            setScelta('approvata');
            setFirmare(true);
          }}
        >
          {t('approva')}
        </Pulsante>
        <Pulsante
          variante="secondario"
          onClick={() => {
            setScelta('rifiutata');
          }}
        >
          {t('rifiuta')}
        </Pulsante>
      </div>
    );
  }
  const riepilogo = t(scelta === 'approvata' ? 'riepilogoApprova' : 'riepilogoRifiuta', {
    titolo,
    n: versione.numero,
    file: versione.nomeFile,
  });
  return (
    <div className="flex flex-col gap-3">
      {scelta === 'rifiutata' && !firmare ? (
        <form
          noValidate
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (nota.trim()) setFirmare(true);
          }}
        >
          <Campo
            etichetta={t('motivoRifiuto')}
            value={nota}
            maxLength={1000}
            aiuto={t('aiutoRifiuto')}
            onChange={(e) => {
              setNota(e.target.value);
            }}
          />
          <Pulsante type="submit" disabled={!nota.trim()}>
            {t('continuaFirma')}
          </Pulsante>
        </form>
      ) : null}
      {firmare ? (
        <Firma
          tenantId={tenantId}
          sedeId={sedeId}
          entitaTipo="documento_versione"
          entitaId={versione.id}
          azione={scelta === 'approvata' ? 'approva' : 'rifiuta'}
          riepilogo={riepilogo}
          occupato={esito.isPending}
          onFirmata={(f) => {
            esito.mutate({
              versioneId: versione.id,
              esito: scelta,
              firmaId: f.id,
              ...(scelta === 'rifiutata' ? { nota: nota.trim() } : {}),
            });
          }}
        />
      ) : null}
      {esito.error ? <AvvisoErrore errore={esito.error} /> : null}
      <Pulsante
        variante="fantasma"
        className="self-start"
        onClick={() => {
          setScelta(null);
          setFirmare(false);
          setNota('');
        }}
      >
        {t('annulla')}
      </Pulsante>
    </div>
  );
}
