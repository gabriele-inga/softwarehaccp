import { classi, classiControllo, classiTabella, Pulsante } from '@haccp/ui';
import {
  applicaProfilo,
  FUNZIONALITA,
  LIVELLI,
  livelloAlmeno,
  PROFILI_PERMESSI,
  type Funzionalita,
  type Livello,
  type ProfiloPermessi,
  type VoceOverrideApi,
} from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryPermessi, useSalvaPermessi } from '../../api/persone.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';

const classeCampo = classi(classiControllo(), 'px-2');
const PREDEFINITO = 'predefinito';
/** Sul telefono ogni funzione sta su due righe: il nome sopra, permesso e approvazione sotto. */
const classeRigaMatrice = 'max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_3.5rem] max-sm:items-center';

/**
 * F-021: matrice dei permessi di un membro per funzionalità, per tutte le sedi o per una sede.
 * "Predefinito" = il permesso del ruolo; le scelte oltre il tetto del ruolo non compaiono. F-270:
 * nel pannello laterale.
 */
export function Permessi({
  tenantId,
  membroId,
  nome,
  sedi,
  onChiudi,
  onSalvati,
}: {
  tenantId: string;
  membroId: string;
  nome: string;
  sedi: { id: string; nome: string }[];
  onChiudi: () => void;
  onSalvati: () => void;
}) {
  const { t } = useTranslation('permessi');
  const { t: tComune } = useTranslation('comune');
  const dati = useQuery(queryPermessi(tenantId, membroId));
  const salva = useSalvaPermessi(tenantId, membroId);
  const idAmbito = useId();
  const [ambito, setAmbito] = useState('');
  const [bozza, setBozza] = useState<VoceOverrideApi[] | null>(null);
  const idProfilo = useId();
  const [profilo, setProfilo] = useState<ProfiloPermessi | ''>('');
  const [applicato, setApplicato] = useState(false);
  const d = dati.data;
  const voci = bozza ?? d?.override ?? [];
  const sedeId = ambito || null;
  const voce = (f: Funzionalita) => voci.find((v) => v.funzionalita === f && v.sedeId === sedeId);
  const imposta = (
    f: Funzionalita,
    nuova: Omit<VoceOverrideApi, 'funzionalita' | 'sedeId'> | null,
  ) => {
    const altre = voci.filter((v) => !(v.funzionalita === f && v.sedeId === sedeId));
    setBozza(nuova ? [...altre, { ...nuova, funzionalita: f, sedeId }] : altre);
    setApplicato(false);
  };

  return (
    <PannelloModulo
      titolo={t('titolo', { nome })}
      descrizione={t('spiegazione')}
      onChiudi={onChiudi}
      onInvia={() => {
        if (d) salva.mutate(voci, { onSuccess: onSalvati });
      }}
      azione={t('salva')}
      azioneInCorso={salva.isPending ? t('salvataggio') : t('salva')}
      inCorso={salva.isPending || !d}
      avviso={salva.error ? <AvvisoErrore errore={salva.error} /> : null}
    >
      {dati.error ? <AvvisoErrore errore={dati.error} /> : null}
      {dati.isPending ? <p className="text-sm text-neutro-600">{tComune('caricamento')}</p> : null}
      {d ? (
        <>
          <div className="flex flex-col gap-1">
            <label htmlFor={idAmbito} className="font-medium md:text-sm">
              {t('ambito')}
            </label>
            <select
              id={idAmbito}
              className={classeCampo}
              value={ambito}
              onChange={(e) => {
                setAmbito(e.target.value);
              }}
            >
              <option value="">{t('tutteLeSedi')}</option>
              {sedi.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </select>
          </div>
          {/* F-248: profili predefiniti "Produzione" e "Magazzino", modificabili prima del salvataggio. */}
          <div className="flex flex-col gap-1">
            <label htmlFor={idProfilo} className="font-medium md:text-sm">
              {t('profilo')}
            </label>
            <p className="text-sm text-neutro-600">{t('profiloSpiegazione')}</p>
            <div className="flex items-center gap-2">
              <select
                id={idProfilo}
                className={classeCampo}
                value={profilo}
                onChange={(e) => {
                  setProfilo(e.target.value as ProfiloPermessi | '');
                }}
              >
                <option value="">{t('profiloNessuno')}</option>
                {PROFILI_PERMESSI.map((p) => (
                  <option key={p} value={p}>
                    {t(`profili.${p}`)}
                  </option>
                ))}
              </select>
              <Pulsante
                variante="secondario"
                className="shrink-0"
                disabled={!profilo}
                onClick={() => {
                  if (!profilo) return;
                  setBozza(applicaProfilo(voci, profilo, sedeId, d.tetti));
                  setApplicato(true);
                }}
              >
                {t('applicaProfilo')}
              </Pulsante>
            </div>
            {applicato ? (
              <p role="status" className="text-sm">
                {t('profiloApplicato')}
              </p>
            ) : null}
          </div>
          <div className="overflow-x-auto rounded-lg border border-bordo">
            <table className={classiTabella.tabella}>
              <thead className={classiTabella.intestazione}>
                <tr className={classeRigaMatrice}>
                  <th className={classi(classiTabella.cellaIntestazione, 'px-2 max-sm:sr-only')}>
                    {t('funzionalita')}
                  </th>
                  <th className={classi(classiTabella.cellaIntestazione, 'px-2')}>
                    {t('livello')}
                  </th>
                  <th className={classi(classiTabella.cellaIntestazione, 'px-2')}>
                    <abbr title={t('approvazione')}>{t('a')}</abbr>
                  </th>
                </tr>
              </thead>
              <tbody>
                {FUNZIONALITA.map((f) => {
                  const v = voce(f);
                  const tetto = d.tetti[f];
                  const predef = d.predefiniti[f];
                  const ammessi = LIVELLI.filter((l) => livelloAlmeno(tetto.livello, l));
                  return (
                    <tr key={f} className={classi(classiTabella.riga, classeRigaMatrice)}>
                      <th
                        scope="row"
                        className="px-2 py-1 font-normal max-sm:col-span-full max-sm:pb-0 max-sm:font-medium"
                      >
                        {t(`funzioni.${f}`)}
                      </th>
                      <td className="px-2 py-1">
                        <select
                          aria-label={t('livelloDi', { funzione: t(`funzioni.${f}`) })}
                          className={classeCampo}
                          value={v ? v.livello : PREDEFINITO}
                          onChange={(e) => {
                            const val = e.target.value;
                            imposta(
                              f,
                              val === PREDEFINITO
                                ? null
                                : {
                                    livello: val as Livello,
                                    approvazione: v?.approvazione ?? false,
                                  },
                            );
                          }}
                        >
                          <option value={PREDEFINITO}>
                            {t('predefinito', { livello: t(`livelli.${predef.livello}`) })}
                          </option>
                          {ammessi.map((l) => (
                            <option key={l} value={l}>
                              {t(`livelli.${l}`)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-1 py-1 sm:px-2">
                        <label className="flex size-tocco items-center justify-center md:size-controllo">
                          <input
                            type="checkbox"
                            className="size-5"
                            aria-label={t('approvazioneDi', { funzione: t(`funzioni.${f}`) })}
                            disabled={!v || !tetto.approvazione}
                            checked={v ? v.approvazione : predef.approvazione}
                            onChange={(e) => {
                              if (v)
                                imposta(f, { livello: v.livello, approvazione: e.target.checked });
                            }}
                          />
                        </label>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </PannelloModulo>
  );
}
