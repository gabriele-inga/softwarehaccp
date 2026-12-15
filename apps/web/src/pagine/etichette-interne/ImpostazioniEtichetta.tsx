import { CAMPI_ETICHETTA_INTERNA, type CampoEtichettaInterna } from '@haccp/shared';
import { CorpoPannello, PannelloLaterale, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  queryImpostazioniEtichette,
  useSalvaImpostazioniEtichette,
} from '../../api/etichette-interne.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { useTestiPannello } from '../../componenti/elenco/PannelloModulo.js';
import { AvvisoOk } from '../accesso/comune.js';
import { GestioneFormati } from './formati.js';

interface ProprietaSezione {
  tenantId: string;
  /** Ci sono scelte non ancora salvate: la chiusura del pannello chiede conferma. */
  onModificato: (modificato: boolean) => void;
}

/**
 * F-270: impostazioni dell'etichetta (chi ha `config_registri`) nel pannello largo: a sinistra i
 * campi da stampare, a destra i formati. Ognuno si salva da solo, il pannello resta aperto.
 */
export function ImpostazioniEtichetta({
  tenantId,
  onChiudi,
}: {
  tenantId: string;
  onChiudi: () => void;
}) {
  const { t } = useTranslation('etichetteInterne');
  const testi = useTestiPannello();
  const [campi, setCampi] = useState(false);
  const [formati, setFormati] = useState(false);
  return (
    <PannelloLaterale
      aperto
      larghezza="larga"
      onChiudi={onChiudi}
      titolo={t('impostazioni')}
      nonSalvato={campi || formati}
      testi={testi}
    >
      <CorpoPannello className="grid grid-cols-1 content-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <CampiEtichetta tenantId={tenantId} onModificato={setCampi} />
        <GestioneFormati tenantId={tenantId} onModificato={setFormati} />
      </CorpoPannello>
    </PannelloLaterale>
  );
}

/** F-144: campi facoltativi delle etichette interne dell'azienda (`config_registri`). */
function CampiEtichetta({ tenantId, onModificato }: ProprietaSezione) {
  const q = useQuery(queryImpostazioniEtichette(tenantId));
  if (q.error) return <AvvisoErrore errore={q.error} />;
  if (!q.data) return null;
  return <ModuloCampi tenantId={tenantId} iniziali={q.data.campi} onModificato={onModificato} />;
}

function ModuloCampi({
  tenantId,
  iniziali,
  onModificato,
}: ProprietaSezione & { iniziali: readonly CampoEtichettaInterna[] }) {
  const { t } = useTranslation('etichetteInterne');
  const salva = useSalvaImpostazioniEtichette(tenantId);
  const [scelti, setScelti] = useState<CampoEtichettaInterna[]>([...iniziali]);
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onChange={() => {
        onModificato(true);
      }}
      onSubmit={(e) => {
        e.preventDefault();
        salva.mutate(
          { campi: scelti },
          {
            onSuccess: () => {
              onModificato(false);
            },
          },
        );
      }}
    >
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-titolo-scheda">{t('campi.titolo')}</legend>
        <p className="text-sm text-neutro-600">{t('campi.spiegazione')}</p>
        {CAMPI_ETICHETTA_INTERNA.map((c) => (
          <label
            key={c}
            className="flex min-h-tocco items-center gap-2.5 md:min-h-controllo md:text-sm"
          >
            <input
              type="checkbox"
              checked={scelti.includes(c)}
              onChange={(e) => {
                const attivo = e.target.checked;
                setScelti((v) => (attivo ? [...v, c] : v.filter((x) => x !== c)));
              }}
            />
            {t(`campi.voci.${c}`)}
          </label>
        ))}
      </fieldset>
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      {salva.isSuccess ? <AvvisoOk>{t('campi.salvati')}</AvvisoOk> : null}
      <Pulsante type="submit" className="self-start" disabled={salva.isPending}>
        {salva.isPending ? t('campi.salvataggio') : t('campi.salva')}
      </Pulsante>
    </form>
  );
}
