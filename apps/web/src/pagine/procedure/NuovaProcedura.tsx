/**
 * F-231, F-270: i due pannelli della pagina delle procedure. Il catalogo mostra i 26 modelli di
 * esempio; il modulo crea la procedura, vuota o da un modello, e apre la bozza.
 */
import {
  modelliPerTipologia,
  modelloProcedura,
  TIPOLOGIE_ATTIVITA,
  type ModelloProcedura,
} from '@haccp/shared';
import { Badge, CorpoPannello, PannelloLaterale, Pulsante, Selezione } from '@haccp/ui';
import { useNavigate } from '@tanstack/react-router';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useProcedure } from '../../api/procedure.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo, useTestiPannello } from '../../componenti/elenco/PannelloModulo.js';

/** Valore della selezione per la procedura aziendale. */
const AZIENDALE = 'aziendale';

/** Menu a scelta con l'etichetta sopra. */
function Scelta({
  etichetta,
  valore,
  onCambia,
  opzioni,
}: {
  etichetta: string;
  valore: string;
  onCambia: (valore: string) => void;
  opzioni: readonly { valore: string; testo: string }[];
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium md:text-sm">
        {etichetta}
      </label>
      <Selezione
        id={id}
        value={valore}
        onChange={(e) => {
          onCambia(e.target.value);
        }}
      >
        {opzioni.map((o) => (
          <option key={o.valore} value={o.valore}>
            {o.testo}
          </option>
        ))}
      </Selezione>
    </div>
  );
}

/** Nuova procedura: senza modello serve il titolo, con un modello lo porta lui. */
export function ModuloProcedura({
  tenantId,
  modelloIniziale,
  onChiudi,
}: {
  tenantId: string;
  /** Codice del modello scelto nel catalogo. */
  modelloIniziale: string | null;
  onChiudi: () => void;
}) {
  const { t } = useTranslation('procedure');
  const { sede, sedi } = useSedeCorrente(tenantId);
  const op = useProcedure(tenantId);
  const navigate = useNavigate();
  const [codice, setCodice] = useState(modelloIniziale ?? '');
  const [sedeScelta, setSedeScelta] = useState(sede?.id ?? AZIENDALE);
  const [titolo, setTitolo] = useState('');
  const [tentato, setTentato] = useState(false);
  const modello = codice ? modelloProcedura(codice) : undefined;
  function invia() {
    setTentato(true);
    if (!modello && titolo.trim() === '') return;
    op.adotta.mutate(
      {
        ...(modello ? { modelloCodice: modello.codice } : { titolo: titolo.trim() }),
        sedeId: sedeScelta === AZIENDALE ? null : sedeScelta,
      },
      {
        onSuccess: (p) => {
          void navigate({
            to: '/t/$tenantId/procedure/$proceduraId',
            params: { tenantId, proceduraId: p.id },
          });
        },
      },
    );
  }
  return (
    <PannelloModulo
      titolo={t('nuova')}
      descrizione={t('spiegazioneNuova')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={modello ? t('adottaConferma') : t('crea')}
      azioneInCorso={t('creazione')}
      inCorso={op.adotta.isPending}
      avviso={op.adotta.error ? <AvvisoErrore errore={op.adotta.error} /> : null}
    >
      <Scelta
        etichetta={t('modelloDiPartenza')}
        valore={codice}
        onCambia={setCodice}
        opzioni={[
          { valore: '', testo: t('senzaModello') },
          ...modelliPerTipologia(undefined).map((m) => ({ valore: m.codice, testo: m.titolo })),
        ]}
      />
      {modello ? null : (
        <Campo
          etichetta={t('titoloNuova')}
          value={titolo}
          maxLength={200}
          errori={tentato && titolo.trim() === '' ? [t('obbligatorio')] : undefined}
          onChange={(e) => {
            setTitolo(e.target.value);
          }}
        />
      )}
      <Scelta
        etichetta={t('perSede')}
        valore={sedeScelta}
        onCambia={setSedeScelta}
        opzioni={[
          ...sedi.map((s) => ({ valore: s.id, testo: s.nome })),
          { valore: AZIENDALE, testo: t('aziendale') },
        ]}
      />
    </PannelloModulo>
  );
}

/** Catalogo dei modelli: filtro per tipologia, quante volte sono già adottati e «Adotta». */
export function CatalogoProcedure({
  adozioni,
  onAdotta,
  onChiudi,
}: {
  adozioni: ReadonlyMap<string, number>;
  /** Assente per chi può solo leggere. */
  onAdotta?: ((modello: ModelloProcedura) => void) | undefined;
  onChiudi: () => void;
}) {
  const { t } = useTranslation('procedure');
  const testi = useTestiPannello();
  const [tipologia, setTipologia] = useState('');
  const modelli = modelliPerTipologia(TIPOLOGIE_ATTIVITA.find((x) => x === tipologia));
  return (
    <PannelloLaterale
      aperto
      larghezza="larga"
      onChiudi={onChiudi}
      titolo={t('catalogo')}
      descrizione={t('catalogoNota')}
      testi={testi}
    >
      <CorpoPannello>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Scelta
            etichetta={t('filtroTipologia')}
            valore={tipologia}
            onCambia={setTipologia}
            opzioni={[
              { valore: '', testo: t('tutteTipologie') },
              ...TIPOLOGIE_ATTIVITA.map((x) => ({ valore: x, testo: t(`tipologie.${x}`) })),
            ]}
          />
          <span role="status" className="text-sm text-neutro-600 tabular-nums">
            {t('catalogoConteggio', { count: modelli.length })}
          </span>
        </div>
        <ul aria-label={t('catalogo')} className="flex flex-col divide-y divide-bordo">
          {modelli.map((m) => {
            const adottate = adozioni.get(m.codice) ?? 0;
            return (
              <li key={m.codice} className="flex items-center justify-between gap-3 py-2.5">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h3 className="font-medium">
                      {m.numero}. {m.titolo}
                    </h3>
                    <Badge tono="info">{t('esempio')}</Badge>
                  </div>
                  <p className="text-sm text-neutro-600">
                    {[
                      m.tipologie.map((x) => t(`tipologie.${x}`)).join(', '),
                      t('fonte', { paragrafi: `§22, ${m.paragrafiWord.join(', ')}` }),
                      adottate > 0 ? t('giaAdottata', { count: adottate }) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                {onAdotta ? (
                  <Pulsante
                    variante="secondario"
                    className="shrink-0"
                    aria-label={t('adottaTitolo', { titolo: m.titolo })}
                    onClick={() => {
                      onAdotta(m);
                    }}
                  >
                    {t('adotta')}
                  </Pulsante>
                ) : null}
              </li>
            );
          })}
        </ul>
      </CorpoPannello>
    </PannelloLaterale>
  );
}
