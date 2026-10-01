import {
  FUNZIONALITA,
  LIVELLI,
  livelloAlmeno,
  type Funzionalita,
  type Livello,
  type VoceOverrideApi,
} from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryPermessi, useSalvaPermessi } from '../../api/persone.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

const classeCampo = 'min-h-tocco w-full rounded-md border border-neutro-300 bg-white px-2';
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
  };

  return (
    <form
      noValidate
      aria-label={t('titolo', { nome })}
      className="flex flex-col gap-3 border-t border-neutro-100 pt-3"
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
      <p className="text-sm text-neutro-700">{t('spiegazione')}</p>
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
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-neutro-300">
            <th className="py-2 pr-2 font-semibold">{t('funzionalita')}</th>
            <th className="py-2 pr-2 font-semibold">{t('livello')}</th>
            <th className="py-2 font-semibold">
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
              <tr key={f} className="border-b border-neutro-100">
                <th scope="row" className="py-1 pr-2 font-normal">
                  {t(`funzioni.${f}`)}
                </th>
                <td className="py-1 pr-2">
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
                <td className="py-1">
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
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      {salva.isSuccess && !bozza ? <AvvisoOk>{t('salvati')}</AvvisoOk> : null}
      <InviaModulo inCorso={salva.isPending} testo={t('salva')} testoInCorso={t('salvataggio')} />
    </form>
  );
}
