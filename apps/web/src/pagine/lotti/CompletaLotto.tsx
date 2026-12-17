import { dataLocale, type VoceLottoProduzione } from '@haccp/shared';
import { Avviso } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryLottiUtilizzabili, useLottiProduzione } from '../../api/lotti-produzione.js';
import { queryRicetta } from '../../api/ricette.js';
import { AttesaElenco } from '../../componenti/elenco/TabellaElenco.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { dataIt } from './comune-produzione.js';
import {
  consumiDaRighe,
  nessunaRiga,
  righeAMeta,
  righeDaComposizione,
  rigaVuota,
  type RigaConsumo,
} from './consumi.js';
import { ErroreLottoProduzione } from './ErroreLottoProduzione.js';
import { RigheConsumo } from './RigheConsumo.js';

/**
 * F-273: aggiunge i lotti consumati a un lotto già registrato. Se ne può indicare anche solo una
 * parte e tornare più tardi. Si propongono i lotti che c'erano il giorno della produzione.
 */
export function CompletaLotto({
  tenantId,
  sedeId,
  lotto,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  sedeId: string;
  lotto: VoceLottoProduzione;
  onChiudi: () => void;
  onSalvato: () => void;
}) {
  const { t } = useTranslation('lottiProduzione');
  const disponibili = useQuery(queryLottiUtilizzabili(tenantId, sedeId, lotto.id));
  const ricetta = useQuery(queryRicetta(tenantId, lotto.ricettaId));
  const { completa } = useLottiProduzione(tenantId, sedeId);
  const [scritte, setScritte] = useState<RigaConsumo[] | null>(null);
  const [tentato, setTentato] = useState(false);
  // Un lotto già completato in parte riparte da una riga libera, non da tutta la ricetta.
  const proposte =
    ricetta.data && lotto.daCompletare
      ? righeDaComposizione(ricetta.data.composizione)
      : [rigaVuota()];
  const righe = scritte ?? proposte;
  const oggi = dataLocale(new Date());

  function invia() {
    setTentato(true);
    if (righeAMeta(righe) || nessunaRiga(righe)) return;
    completa.mutate({ id: lotto.id, consumi: consumiDaRighe(righe) }, { onSuccess: onSalvato });
  }

  return (
    <PannelloModulo
      titolo={t('completa.titolo', { codice: lotto.codice })}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('completa.salva')}
      azioneInCorso={t('salvataggio')}
      inCorso={completa.isPending}
      avviso={
        completa.error ? (
          <ErroreLottoProduzione errore={completa.error} />
        ) : tentato && nessunaRiga(righe) && !righeAMeta(righe) ? (
          <Avviso tono="attenzione" role="alert">
            <p>{t('completa.nessuno')}</p>
          </Avviso>
        ) : null
      }
    >
      <p className="text-sm text-neutro-600">
        {t('completa.spiegazione', { prodotto: lotto.prodotto, data: dataIt(lotto.prodottoIl) })}
      </p>
      {disponibili.error ? <AvvisoErrore errore={disponibili.error} /> : null}
      {ricetta.isPending || disponibili.isPending ? (
        <AttesaElenco />
      ) : (
        <RigheConsumo
          righe={righe}
          onRighe={(cambia) => {
            setScritte(cambia(righe));
          }}
          disponibili={disponibili.data}
          giorno={lotto.prodottoIl < oggi ? lotto.prodottoIl : oggi}
          tentato={tentato}
        />
      )}
    </PannelloModulo>
  );
}
