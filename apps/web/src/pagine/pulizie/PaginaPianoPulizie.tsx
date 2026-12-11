import { ATTIVITA_PULIZIE, type AttivitaPulizie, type VocePulizie } from '@haccp/shared';
import {
  classiControllo,
  ContenitorePagina,
  IndicatoreStato,
  IntestazionePagina,
  Pulsante,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryProdottiPulizia } from '../../api/prodotti-pulizia.js';
import { queryContesto, queryLocali } from '../../api/query.js';
import {
  queryPianoPulizie,
  useModificaVocePulizie,
  useNuovaVocePulizie,
} from '../../api/pulizie.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';
import { DettaglioProdotto } from '../prodotti-pulizia/DettaglioProdotto.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/piano-pulizie');

/** Modulo di una voce: nuova (svuotato dopo il salvataggio) o in modifica (F-155). */
function ModuloVoce({
  tenantId,
  sedeId,
  voce,
  onFine,
}: {
  tenantId: string;
  sedeId: string;
  voce?: VocePulizie;
  onFine?: (salvata: boolean) => void;
}) {
  const { t } = useTranslation('pulizie');
  const { t: tP } = useTranslation('prodottiPulizia');
  const locali = useQuery(queryLocali(tenantId, sedeId));
  // F-225: prodotti dell'anagrafica (attivi, più quello già collegato anche se disattivato).
  const prodotti = useQuery(queryProdottiPulizia(tenantId));
  const idProdotto = useId();
  const nuova = useNuovaVocePulizie(tenantId, sedeId);
  const modifica = useModificaVocePulizie(tenantId, sedeId);
  const salva = voce ? modifica : nuova;
  const idLocale = useId();
  const [superficie, setSuperficie] = useState(voce?.superficie ?? '');
  const [localeId, setLocaleId] = useState(voce?.localeId ?? '');
  const [prodotto, setProdotto] = useState(voce?.prodotto ?? '');
  const [metodo, setMetodo] = useState(voce?.metodo ?? '');
  const [prodottoId, setProdottoId] = useState(voce?.prodottoId ?? '');
  const [verifica, setVerifica] = useState(voce?.verifica ?? '');
  const scelte = (prodotti.data?.prodotti ?? []).filter(
    (p) => p.attivo || p.id === voce?.prodottoId,
  );
  const [attivita, setAttivita] = useState<AttivitaPulizie>(voce?.attivita ?? 'pulizia');
  const [tentato, setTentato] = useState(false);

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!superficie.trim()) return;
    const dati = {
      superficie: superficie.trim(),
      localeId: localeId || null,
      prodottoId: prodottoId || null,
      prodotto,
      metodo,
      verifica,
    };
    if (voce) {
      modifica.mutate({ id: voce.id, ...dati }, { onSuccess: () => onFine?.(true) });
      return;
    }
    nuova.mutate(
      { ...dati, attivita },
      {
        onSuccess: () => {
          setSuperficie('');
          setProdotto('');
          setProdottoId('');
          setMetodo('');
          setVerifica('');
          setTentato(false);
        },
      },
    );
  }
  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={voce ? t('modificaVoce', { nome: voce.superficie }) : undefined}
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
    >
      {voce ? null : (
        <fieldset className="flex flex-wrap gap-x-6">
          <legend className="font-medium">{t('attivita')}</legend>
          {ATTIVITA_PULIZIE.map((a) => (
            <label key={a} className="flex min-h-tocco items-center gap-2">
              <input
                type="radio"
                name="attivita"
                className="size-5"
                checked={attivita === a}
                onChange={() => {
                  setAttivita(a);
                }}
              />
              <span>{t(`attivitaNomi.${a}`)}</span>
            </label>
          ))}
        </fieldset>
      )}
      <Campo
        etichetta={t('superficie')}
        value={superficie}
        maxLength={120}
        errori={tentato && !superficie.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setSuperficie(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={idLocale} className="font-medium">
          {t('locale')}
        </label>
        <select
          id={idLocale}
          className={classiControllo()}
          value={localeId}
          onChange={(e) => {
            setLocaleId(e.target.value);
          }}
        >
          <option value="">{t('nessunLocale')}</option>
          {(locali.data?.locali ?? []).map((l) => (
            <option key={l.id} value={l.id}>
              {l.nome}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={idProdotto} className="font-medium">
          {tP('prodottoAnagrafica')}
        </label>
        <select
          id={idProdotto}
          className={classiControllo()}
          value={prodottoId}
          onChange={(e) => {
            setProdottoId(e.target.value);
          }}
        >
          <option value="">{tP('nessunProdotto')}</option>
          {scelte.map((p) => (
            <option key={p.id} value={p.id}>
              {`${p.nome} · ${tP(`tipi.${p.tipo}`)}`}
            </option>
          ))}
        </select>
      </div>
      <Campo
        etichetta={t('prodotto')}
        value={prodotto}
        maxLength={200}
        onChange={(e) => {
          setProdotto(e.target.value);
        }}
      />
      <Campo
        etichetta={t('metodo')}
        value={metodo}
        maxLength={1000}
        onChange={(e) => {
          setMetodo(e.target.value);
        }}
      />
      <Campo
        etichetta={tP('verifica')}
        value={verifica}
        maxLength={500}
        onChange={(e) => {
          setVerifica(e.target.value);
        }}
      />
      {voce ? null : <p className="text-sm text-neutro-600">{t('spiegazioneFrequenza')}</p>}
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      <InviaModulo
        inCorso={salva.isPending}
        testo={voce ? t('salvaModifiche') : t('aggiungi')}
        testoInCorso={t('salvataggio')}
      />
      {voce ? (
        <button
          type="button"
          className="min-h-tocco font-medium text-accento underline"
          onClick={() => onFine?.(false)}
        >
          {t('annulla')}
        </button>
      ) : null}
    </form>
  );
}

/** F-041: piano pulizie della sede corrente; ogni voce ha il suo punto di controllo. */
export function PaginaPianoPulizie() {
  const { t } = useTranslation('pulizie');
  const { t: tP } = useTranslation('prodottiPulizia');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const piano = useQuery({
    ...queryPianoPulizie(tenantId, sede?.id ?? ''),
    enabled: sede !== undefined,
  });
  const contesto = useQuery(queryContesto(tenantId));
  const gestione = contesto.data?.permessi.config_registri.livello === 'gestione';
  const [inModifica, setInModifica] = useState<string | null>(null);
  const [salvata, setSalvata] = useState(false);
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina
        titolo={t('titoloPiano')}
        sottotitolo={sede ? sede.nome : undefined}
        azioni={
          <>
            {/* F-173: storico delle esecuzioni per addetto. */}
            <Pulsante asChild variante="secondario">
              <Link to="/t/$tenantId/pulizie/storico" params={{ tenantId }}>
                {t('vediStorico')}
              </Link>
            </Pulsante>
            {/* F-225: detergenti e sanificanti con dosaggi e schede. */}
            <Pulsante asChild variante="secondario">
              <Link to="/t/$tenantId/impostazioni/prodotti-pulizia" params={{ tenantId }}>
                {tP('vaiProdotti')}
              </Link>
            </Pulsante>
          </>
        }
      />
      {piano.error ? <AvvisoErrore errore={piano.error} /> : null}
      {piano.isSuccess && piano.data.voci.length === 0 ? (
        <p className="text-neutro-600">{t('nessunaVoce')}</p>
      ) : null}
      {salvata ? <p role="status">{t('salvata')}</p> : null}
      {piano.isSuccess && piano.data.voci.length > 0
        ? ATTIVITA_PULIZIE.map((attivita) => {
            const voci = piano.data.voci.filter((v) => v.attivita === attivita);
            return (
              <section
                key={attivita}
                className="flex flex-col gap-2"
                aria-labelledby={`sezione-${attivita}`}
              >
                <h2 id={`sezione-${attivita}`} className="px-1 text-titolo-sezione">
                  {attivita === 'pulizia' ? t('sezionePulizie') : t('sezioneSanificazioni')}
                </h2>
                {voci.length === 0 ? (
                  <p className="px-1 text-neutro-600">{t('nessunaVoceSezione')}</p>
                ) : null}
                <ul className="flex flex-col gap-2">
                  {voci.map((v) =>
                    inModifica === v.id && sede ? (
                      <li key={v.id}>
                        <ModuloVoce
                          tenantId={tenantId}
                          sedeId={sede.id}
                          voce={v}
                          onFine={(ok) => {
                            setInModifica(null);
                            setSalvata(ok);
                          }}
                        />
                      </li>
                    ) : (
                      <li
                        key={v.id}
                        className="flex flex-col gap-1 rounded-lg bg-superficie p-4 shadow-scheda"
                      >
                        <span className="font-medium">
                          {v.superficie}
                          {v.locale ? ` · ${v.locale}` : ''}
                        </span>
                        {v.prodottoAnagrafica ? (
                          <>
                            <span className="text-sm">
                              {t('conProdotto', { prodotto: v.prodottoAnagrafica.nome })}
                            </span>
                            <DettaglioProdotto
                              tenantId={tenantId}
                              prodotto={v.prodottoAnagrafica}
                            />
                          </>
                        ) : null}
                        {v.prodotto ? (
                          <span className="text-sm">
                            {t('conProdotto', { prodotto: v.prodotto })}
                          </span>
                        ) : null}
                        {v.metodo ? (
                          <span className="text-sm text-neutro-600">{v.metodo}</span>
                        ) : null}
                        {v.verifica ? (
                          <span className="text-sm text-neutro-600">
                            {tP('conVerifica', { verifica: v.verifica })}
                          </span>
                        ) : null}
                        <span className="flex flex-wrap items-center gap-2">
                          {v.configurato ? (
                            <IndicatoreStato stato="ok">{t('configurata')}</IndicatoreStato>
                          ) : (
                            <IndicatoreStato stato="attenzione">
                              {t('daConfigurare')}
                            </IndicatoreStato>
                          )}
                          {sede ? (
                            <Link
                              to="/t/$tenantId/impostazioni/punti-controllo/$sedeId/$puntoId"
                              params={{ tenantId, sedeId: sede.id, puntoId: v.puntoId }}
                              className="min-h-tocco content-center font-medium text-accento underline"
                            >
                              {t('frequenza', { nome: v.superficie })}
                            </Link>
                          ) : null}
                          {gestione ? (
                            <button
                              type="button"
                              className="min-h-tocco font-medium text-accento underline"
                              aria-label={t('modifica', { nome: v.superficie })}
                              onClick={() => {
                                setSalvata(false);
                                setInModifica(v.id);
                              }}
                            >
                              {t('modificaBreve')}
                            </button>
                          ) : null}
                        </span>
                      </li>
                    ),
                  )}
                </ul>
              </section>
            );
          })
        : null}
      {gestione && sede ? (
        <section className="flex flex-col gap-2" aria-label={t('nuovaVoce')}>
          <h2 className="px-1 text-titolo-sezione">{t('nuovaVoce')}</h2>
          <ModuloVoce tenantId={tenantId} sedeId={sede.id} />
        </section>
      ) : null}
    </ContenitorePagina>
  );
}
