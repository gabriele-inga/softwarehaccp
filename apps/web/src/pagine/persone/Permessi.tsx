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
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

const classeCampo = classi(classiControllo(), 'px-2');
const PREDEFINITO = 'predefinito';

/**
 * F-021: matrice dei permessi di un membro per funzionalità, per tutte le sedi o per una sede.
 * "Predefinito" = il permesso del ruolo; le scelte oltre il tetto del ruolo non compaiono.
 */
export function Permessi({
  tenantId,
  membroId,
  nome,
  sedi,
}: {
  tenantId: string;
  membroId: string;
  nome: string;
  sedi: { id: string; nome: string }[];
}) {
  const { t } = useTranslation('permessi');
  const dati = useQuery(queryPermessi(tenantId, membroId));
  const salva = useSalvaPermessi(tenantId, membroId);
  const idAmbito = useId();
  const [ambito, setAmbito] = useState('');
  const [bozza, setBozza] = useState<VoceOverrideApi[] | null>(null);
  const idProfilo = useId();
  const [profilo, setProfilo] = useState<ProfiloPermessi | ''>('');
  const [applicato, setApplicato] = useState(false);
  if (dati.error) return <AvvisoErrore errore={dati.error} />;
  if (!dati.data) return null;
  const d = dati.data;
  const voci = bozza ?? d.override;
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
    <form
      noValidate
      aria-label={t('titolo', { nome })}
      className="flex flex-col gap-3 border-t border-bordo pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        salva.mutate(voci, {
          onSuccess: () => {
            setBozza(null);
          },
        });
      }}
    >
      <h3 className="font-semibold">{t('titolo', { nome })}</h3>
      <p className="text-sm text-neutro-600">{t('spiegazione')}</p>
      <div className="flex flex-col gap-1">
        <label htmlFor={idAmbito} className="font-medium">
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
        <label htmlFor={idProfilo} className="font-medium">
          {t('profilo')}
        </label>
        <p className="text-sm text-neutro-600">{t('profiloSpiegazione')}</p>
        <div className="flex flex-wrap items-center gap-2">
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
            type="button"
            variante="secondario"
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
            <tr>
              <th className={classi(classiTabella.cellaIntestazione, 'px-2')}>
                {t('funzionalita')}
              </th>
              <th className={classi(classiTabella.cellaIntestazione, 'px-2')}>{t('livello')}</th>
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
                <tr key={f} className={classiTabella.riga}>
                  <th scope="row" className="px-2 py-1 font-normal">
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
                            : { livello: val as Livello, approvazione: v?.approvazione ?? false },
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
                  <td className="px-2 py-1">
                    <input
                      type="checkbox"
                      className="size-5"
                      aria-label={t('approvazioneDi', { funzione: t(`funzioni.${f}`) })}
                      disabled={!v || !tetto.approvazione}
                      checked={v ? v.approvazione : predef.approvazione}
                      onChange={(e) => {
                        if (v) imposta(f, { livello: v.livello, approvazione: e.target.checked });
                      }}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      {salva.isSuccess && !bozza ? <AvvisoOk>{t('salvati')}</AvvisoOk> : null}
      <InviaModulo inCorso={salva.isPending} testo={t('salva')} testoInCorso={t('salvataggio')} />
    </form>
  );
}
