import type { ModificaNc, NonConformita } from '@haccp/shared';
import { classi } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryGravita, useModificaNc } from '../../api/nc.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';
import { AreaTesto, SceltaGravita } from './campi.js';
import { classeSchedaNc } from './comune.js';

type CampoTesto = 'titolo' | 'descrizione' | 'azioneImmediata' | 'causa' | 'azioneCorrettiva';

/**
 * F-051: i dati della non conformità, modificabili finché è aperta. Chi l'ha rilevata cambia
 * titolo, descrizione e azione immediata; chi la gestisce o ne è responsabile anche gravità,
 * causa, azione correttiva e scadenza. F-266: l'assegnazione del responsabile sta nel riepilogo.
 */
export function ModuloNc({
  tenantId,
  nc,
  completo,
}: {
  tenantId: string;
  nc: NonConformita;
  /** Gestione o responsabile: tutti i campi; altrimenti solo quelli di chi ha rilevato. */
  completo: boolean;
}) {
  const { t } = useTranslation('nc');
  const modifica = useModificaNc(tenantId, nc.id);
  const gravita = useQuery(queryGravita(tenantId));
  const [testi, setTesti] = useState<Record<CampoTesto, string>>(() => ({
    titolo: nc.titolo,
    descrizione: nc.descrizione ?? '',
    azioneImmediata: nc.azioneImmediata ?? '',
    causa: nc.causa ?? '',
    azioneCorrettiva: nc.azioneCorrettiva ?? '',
  }));
  const [gravitaId, setGravitaId] = useState(nc.gravita?.id ?? '');
  const [scadenza, setScadenza] = useState(nc.scadenzaAzione ?? '');
  const campo = (k: CampoTesto) => (v: string) => {
    setTesti((x) => ({ ...x, [k]: v }));
    modifica.reset();
  };

  function invia(e: FormEvent) {
    e.preventDefault();
    if (!testi.titolo.trim()) return;
    const dati: ModificaNc = {
      titolo: testi.titolo.trim(),
      descrizione: testi.descrizione.trim() || null,
      azioneImmediata: testi.azioneImmediata.trim() || null,
      ...(completo
        ? {
            causa: testi.causa.trim() || null,
            azioneCorrettiva: testi.azioneCorrettiva.trim() || null,
            gravitaId: gravitaId || null,
            scadenzaAzione: scadenza || null,
          }
        : {}),
    };
    modifica.mutate(dati);
  }

  return (
    <form noValidate onSubmit={invia} className={classi(classeSchedaNc, 'gap-4')}>
      <h2 className="text-titolo-sezione">{t('dettagli')}</h2>
      <Campo
        etichetta={t('campi.titolo')}
        value={testi.titolo}
        maxLength={200}
        errori={testi.titolo.trim() ? undefined : [t('obbligatorio')]}
        onChange={(e) => {
          campo('titolo')(e.target.value);
        }}
      />
      <AreaTesto
        etichetta={t('campi.descrizione')}
        valore={testi.descrizione}
        onValore={campo('descrizione')}
      />
      <AreaTesto
        etichetta={t('campi.azioneImmediata')}
        valore={testi.azioneImmediata}
        onValore={campo('azioneImmediata')}
      />
      {completo ? (
        <>
          {gravita.data ? (
            <div className="sm:max-w-xs">
              <SceltaGravita
                gravita={gravita.data.gravita}
                valore={gravitaId}
                onValore={setGravitaId}
              />
            </div>
          ) : null}
          <h3 className="border-t border-primario/10 pt-4 text-titolo-scheda">
            {t('sezioneCorrettiva')}
          </h3>
          <AreaTesto etichetta={t('campi.causa')} valore={testi.causa} onValore={campo('causa')} />
          <AreaTesto
            etichetta={t('campi.azioneCorrettiva')}
            valore={testi.azioneCorrettiva}
            onValore={campo('azioneCorrettiva')}
          />
          <Campo
            className="sm:max-w-xs"
            etichetta={t('campi.scadenzaAzione')}
            type="date"
            value={scadenza}
            onChange={(e) => {
              setScadenza(e.target.value);
              modifica.reset();
            }}
          />
        </>
      ) : null}
      {modifica.isSuccess ? <AvvisoOk>{t('salvata')}</AvvisoOk> : null}
      {modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
      <div className="md:min-w-40 md:self-start">
        <InviaModulo
          inCorso={modifica.isPending}
          testo={t('salva')}
          testoInCorso={t('salvataggio')}
        />
      </div>
    </form>
  );
}

/** I dati della non conformità per chi non la può modificare (chiusa, annullata, sola lettura). */
export function SolaLetturaNc({ nc }: { nc: NonConformita }) {
  const { t } = useTranslation('nc');
  const righe: [string, string | null][] = [
    [t('campi.descrizione'), nc.descrizione],
    [t('campi.azioneImmediata'), nc.azioneImmediata],
    [t('campi.causa'), nc.causa],
    [t('campi.azioneCorrettiva'), nc.azioneCorrettiva],
  ];
  const presenti = righe.filter(([, v]) => v);
  return (
    <section className={classeSchedaNc}>
      <h2 className="text-titolo-sezione">{t('dettagli')}</h2>
      {presenti.length > 0 ? (
        <dl className="flex flex-col gap-3">
          {presenti.map(([k, v]) => (
            <div key={k} className="flex flex-col gap-0.5">
              <dt className="text-sm font-medium text-neutro-600">{k}:</dt>
              <dd className="whitespace-pre-line">{v}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-neutro-600">{t('nessunDettaglio')}</p>
      )}
    </section>
  );
}
