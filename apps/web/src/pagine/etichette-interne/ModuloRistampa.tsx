import type { VoceRegistroEtichette } from '@haccp/shared';
import { interoTra } from '@haccp/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRistampaEtichette } from '../../api/etichette-interne.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import type { Stampata } from './Foglio.js';
import { SceltaFormato, useFormatiAttivi } from './formati.js';

/** F-145: ristampa dal registro con copie e formato; ogni ristampa è registrata (audit). */
export function ModuloRistampa({
  tenantId,
  sedeId,
  voce,
  onChiudi,
  onStampata,
}: {
  tenantId: string;
  sedeId: string;
  voce: VoceRegistroEtichette;
  onChiudi: () => void;
  onStampata: (s: Stampata) => void;
}) {
  const { t } = useTranslation('etichetteInterne');
  const tf = useTranslation('formatiStampa').t;
  const ristampa = useRistampaEtichette(tenantId, sedeId);
  const { formati, errore } = useFormatiAttivi(tenantId);
  const [copie, setCopie] = useState(String(voce.copie));
  // Proposto il formato della stampa originale finché è attivo (i formati arrivano dopo).
  const [scelto, setFormatoId] = useState<string | null>(null);
  const formatoId =
    scelto ?? (formati.some((f) => f.id === voce.formatoId) ? (voce.formatoId ?? '') : '');
  // F-408: copie lette con il lettore unico dei numeri.
  const copieLette = interoTra(copie, 1, 100);
  const numero = copieLette ?? 1;
  const valide = copieLette !== null;
  return (
    <PannelloModulo
      titolo={tf('ristampa.titolo')}
      descrizione={t('voce', { lotto: voce.lottoInterno, nome: voce.nome })}
      onChiudi={onChiudi}
      onInvia={() => {
        if (!valide) return;
        ristampa.mutate(
          { etichettaId: voce.id, copie: numero, formatoId: formatoId || null },
          {
            onSuccess: (e) => {
              onStampata({ e, salta: 0 });
            },
          },
        );
      }}
      azione={tf('ristampa.conferma')}
      azioneInCorso={tf('ristampa.inCorso')}
      inCorso={ristampa.isPending}
      avviso={ristampa.error ? <AvvisoErrore errore={ristampa.error} /> : null}
    >
      {errore ? <AvvisoErrore errore={errore} /> : null}
      <Campo
        data-autofocus=""
        className="sm:max-w-xs"
        etichetta={tf('ristampa.copie')}
        type="number"
        inputMode="numeric"
        min={1}
        max={100}
        value={copie}
        errori={valide ? undefined : [t('copieNonValide')]}
        onChange={(e) => {
          setCopie(e.target.value);
        }}
      />
      <SceltaFormato formati={formati} valore={formatoId} onCambia={setFormatoId} />
    </PannelloModulo>
  );
}
