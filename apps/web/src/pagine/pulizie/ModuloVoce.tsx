import { ATTIVITA_PULIZIE, type AttivitaPulizie, type VocePulizie } from '@haccp/shared';
import { Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryProdottiPulizia } from '../../api/prodotti-pulizia.js';
import { useModificaVocePulizie, useNuovaVocePulizie } from '../../api/pulizie.js';
import { queryLocali } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';

/** F-155: una voce del piano, nuova o da modificare; F-270: nel pannello laterale. */
export function ModuloVoce({
  tenantId,
  sedeId,
  voce,
  onChiudi,
  onSalvata,
}: {
  tenantId: string;
  sedeId: string;
  voce?: VocePulizie | undefined;
  onChiudi: () => void;
  /** Superficie della voce salvata. */
  onSalvata: (superficie: string) => void;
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

  function invia() {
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
    const onSuccess = () => {
      onSalvata(dati.superficie);
    };
    if (voce) modifica.mutate({ id: voce.id, ...dati }, { onSuccess });
    else nuova.mutate({ ...dati, attivita }, { onSuccess });
  }
  return (
    <PannelloModulo
      titolo={voce ? t('modificaVoce', { nome: voce.superficie }) : t('nuovaVoce')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={voce ? t('salvaModifiche') : t('aggiungi')}
      azioneInCorso={t('salvataggio')}
      inCorso={salva.isPending}
      avviso={salva.error ? <AvvisoErrore errore={salva.error} /> : null}
    >
      {voce ? null : (
        <fieldset className="flex flex-wrap gap-x-6">
          <legend className="font-medium md:text-sm">{t('attivita')}</legend>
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
        <label htmlFor={idLocale} className="font-medium md:text-sm">
          {t('locale')}
        </label>
        <Selezione
          id={idLocale}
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
        </Selezione>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={idProdotto} className="font-medium md:text-sm">
          {tP('prodottoAnagrafica')}
        </label>
        <Selezione
          id={idProdotto}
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
        </Selezione>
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
    </PannelloModulo>
  );
}
