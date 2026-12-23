import {
  interoTra,
  FONTE_BONIFICA,
  TRATTAMENTI_PARASSITI,
  type AbbattimentoEtichetta,
  type EtichettaInterna,
  type PropostaEtichettaInterna,
} from '@haccp/shared';
import { BarraPannello, CorpoPannello, PannelloLaterale, Pulsante, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryPropostaEtichetta, useStampaEtichette } from '../../api/etichette-interne.js';
import { queryPreparazioni } from '../../api/lotti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { useTestiPannello } from '../../componenti/elenco/PannelloModulo.js';
import { dataOraLocale, gradi } from './date.js';
import { Etichetta } from './Etichetta.js';
import type { Stampata } from './Foglio.js';
import { SceltaFormato, useFormatiAttivi, useFormatoScelto } from './formati.js';

/**
 * F-103/F-270: stampa delle etichette di una preparazione nel pannello largo: prima la
 * preparazione, poi i campi a sinistra e l'etichetta come verrà stampata a destra.
 */
export function StampaEtichette({
  tenantId,
  sedeId,
  iniziale,
  scrive,
  onStampata,
  onChiudi,
}: {
  tenantId: string;
  sedeId: string;
  /** Preparazione già scelta nell'indirizzo (dalla preparazione appena registrata). */
  iniziale: string;
  scrive: boolean;
  onStampata: (s: Stampata) => void;
  onChiudi: () => void;
}) {
  const { t } = useTranslation('etichetteInterne');
  const id = useId();
  const testi = useTestiPannello();
  const preparazioni = useQuery(queryPreparazioni(tenantId, sedeId));
  const [scelta, setScelta] = useState(iniziale);
  const [modificata, setModificata] = useState(false);
  const proposta = useQuery({
    ...queryPropostaEtichetta(tenantId, sedeId, scelta),
    enabled: scelta !== '',
  });
  const elenco = preparazioni.data?.preparazioni ?? [];
  const errore = preparazioni.error ?? proposta.error;
  return (
    <PannelloLaterale
      aperto
      larghezza="larga"
      onChiudi={onChiudi}
      titolo={t('stampaEtichette')}
      nonSalvato={modificata}
      testi={testi}
    >
      {preparazioni.data && elenco.length === 0 ? null : (
        <div className="flex flex-col gap-1 px-4 pt-4 md:px-5">
          <label htmlFor={`${id}-p`} className="font-medium md:text-sm">
            {t('preparazione')}
          </label>
          <Selezione
            id={`${id}-p`}
            data-autofocus=""
            value={scelta}
            onChange={(e) => {
              setModificata(false);
              setScelta(e.target.value);
            }}
          >
            <option value="">{t('scegli')}</option>
            {elenco.map((p) => (
              <option key={p.id} value={p.id}>
                {t('voce', { lotto: p.lottoInterno, nome: p.nome })}
              </option>
            ))}
          </Selezione>
        </div>
      )}
      {scelta && proposta.data ? (
        <ModuloStampa
          key={scelta}
          tenantId={tenantId}
          sedeId={sedeId}
          preparazioneId={scelta}
          scrive={scrive}
          p={proposta.data}
          onStampata={onStampata}
          onModificata={() => {
            setModificata(true);
          }}
        />
      ) : (
        <CorpoPannello>
          {errore ? <AvvisoErrore errore={errore} /> : null}
          <p className="text-sm text-neutro-600">
            {preparazioni.data && elenco.length === 0
              ? t('nessunaPreparazione')
              : t('primaLaPreparazione')}
          </p>
        </CorpoPannello>
      )}
    </PannelloLaterale>
  );
}

function ModuloStampa({
  tenantId,
  sedeId,
  preparazioneId,
  scrive,
  p,
  onStampata,
  onModificata,
}: {
  tenantId: string;
  sedeId: string;
  preparazioneId: string;
  scrive: boolean;
  p: PropostaEtichettaInterna;
  onStampata: (s: Stampata) => void;
  onModificata: () => void;
}) {
  const { t } = useTranslation('etichetteInterne');
  const tf = useTranslation('formatiStampa').t;
  const tBarra = useTranslation('barraStrumenti').t;
  const stampa = useStampaEtichette(tenantId, sedeId, preparazioneId);
  const { formati, errore: erroreFormati } = useFormatiAttivi(tenantId);
  const [formatoId, setFormatoId] = useFormatoScelto(tenantId);
  const formato = formati.find((f) => f.id === formatoId) ?? null;
  const [salta, setSalta] = useState('0');
  const postiFoglio = formato?.tipo === 'foglio' ? formato.colonne * formato.righe : 0;
  // F-408: interi letti con il lettore unico dei numeri; posti da saltare vuoti = nessuno.
  const saltaLetto = postiFoglio === 0 ? 0 : interoTra(salta.trim() || '0', 0, postiFoglio - 1);
  const saltaNumero = saltaLetto ?? 0;
  const saltaValido = saltaLetto !== null;
  const [copie, setCopie] = useState('1');
  const [scadenza, setScadenza] = useState(p.scadenza ?? '');
  const [conservazione, setConservazione] = useState(p.conservazione ?? '');
  const [registrazioneId, setRegistrazioneId] = useState('');
  const abbattimento = p.abbattimenti.find((a) => a.registrazioneId === registrazioneId) ?? null;
  const copieLette = interoTra(copie, 1, 100);
  const numero = copieLette ?? 1;
  const copieValide = copieLette !== null;
  const [tentato, setTentato] = useState(false);
  function invia() {
    setTentato(true);
    if (!copieValide || !saltaValido) return;
    stampa.mutate(
      {
        copie: numero,
        scadenza: scadenza || null,
        conservazione: conservazione.trim() || null,
        registrazioneId: registrazioneId || null,
        formatoId: formato?.id ?? null,
      },
      {
        onSuccess: (e) => {
          onStampata({ e, salta: postiFoglio > 0 ? saltaNumero : 0 });
        },
      },
    );
  }
  const anteprima: Omit<
    EtichettaInterna,
    'id' | 'sedeId' | 'copie' | 'operatore' | 'stampataIl' | 'formato' | 'ristampaDi'
  > = {
    ...p,
    scadenza: scadenza || null,
    conservazione: conservazione.trim() || null,
    abbattimento,
  };
  return (
    <form
      noValidate
      aria-label={t('stampaEtichette')}
      className="flex min-h-0 flex-1 flex-col"
      onChange={onModificata}
      onSubmit={(e) => {
        e.preventDefault();
        invia();
      }}
    >
      <CorpoPannello className="grid grid-cols-1 content-start gap-x-6 gap-y-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <Campo
            etichetta={t('copie')}
            type="number"
            inputMode="numeric"
            min={1}
            max={100}
            value={copie}
            errori={tentato && !copieValide ? [t('copieNonValide')] : undefined}
            onChange={(e) => {
              setCopie(e.target.value);
            }}
          />
          <Campo
            etichetta={t('scadenza')}
            type="date"
            value={scadenza}
            aiuto={
              p.giorni === null ? t('aiutoScadenzaVuota') : t('aiutoScadenza', { n: p.giorni })
            }
            onChange={(e) => {
              setScadenza(e.target.value);
            }}
          />
          <Campo
            etichetta={t('conservazione')}
            maxLength={120}
            value={conservazione}
            aiuto={t('aiutoConservazione')}
            onChange={(e) => {
              setConservazione(e.target.value);
            }}
          />
          {p.campi.includes('abbattimento') ? (
            <SceltaAbbattimento
              abbattimenti={p.abbattimenti}
              valore={registrazioneId}
              onCambia={setRegistrazioneId}
            />
          ) : null}
          {erroreFormati ? <AvvisoErrore errore={erroreFormati} /> : null}
          <SceltaFormato formati={formati} valore={formatoId} onCambia={setFormatoId} />
          {postiFoglio > 0 ? (
            <Campo
              etichetta={tf('saltaPosti')}
              type="number"
              inputMode="numeric"
              min={0}
              max={postiFoglio - 1}
              value={salta}
              errori={
                tentato && !saltaValido
                  ? [tf('saltaNonValido', { max: postiFoglio - 1 })]
                  : undefined
              }
              aiuto={tf('aiutoSaltaPosti')}
              onChange={(e) => {
                setSalta(e.target.value);
              }}
            />
          ) : null}
        </div>
        {/* Su desktop resta ferma accanto ai campi; sul telefono viene dopo. */}
        <section
          aria-label={t('anteprima')}
          className="flex flex-col gap-2 lg:sticky lg:top-0 lg:self-start"
        >
          <p aria-hidden="true" className="text-titolo-scheda">
            {t('anteprima')}
          </p>
          <Etichetta e={anteprima} />
        </section>
      </CorpoPannello>
      <BarraPannello
        annulla={tBarra('pannello.annulla')}
        avviso={stampa.error ? <AvvisoErrore errore={stampa.error} /> : null}
      >
        {scrive ? (
          <Pulsante type="submit" disabled={stampa.isPending} aria-busy={stampa.isPending}>
            <Printer aria-hidden="true" className="size-4" />
            {stampa.isPending ? t('stampaInCorso') : t('stampa')}
          </Pulsante>
        ) : null}
      </BarraPannello>
    </form>
  );
}

function SceltaAbbattimento({
  abbattimenti,
  valore,
  onCambia,
}: {
  abbattimenti: readonly AbbattimentoEtichetta[];
  valore: string;
  onCambia: (v: string) => void;
}) {
  const { t } = useTranslation('etichetteInterne');
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium md:text-sm">
        {t('abbattimento')}
      </label>
      <Selezione
        id={id}
        value={valore}
        aria-describedby={`${id}-aiuto`}
        onChange={(e) => {
          onCambia(e.target.value);
        }}
      >
        <option value="">{t('nessunAbbattimento')}</option>
        {abbattimenti.map((a) => (
          <option key={a.registrazioneId} value={a.registrazioneId}>
            {[a.prodotto, a.lotto, a.fine ? dataOraLocale(a.fine) : null, a.esito]
              .filter(Boolean)
              .join(' · ')}
          </option>
        ))}
      </Selezione>
      <p id={`${id}-aiuto`} className="text-sm text-neutro-600">
        {abbattimenti.length === 0 ? t('aiutoNessunAbbattimento') : t('aiutoAbbattimento')}{' '}
        {t('riferimentoBonifica', {
          fonte: FONTE_BONIFICA,
          elenco: TRATTAMENTI_PARASSITI.map((x) =>
            t(`trattamenti.${x.codice}`, {
              gradi: gradi(x.temperaturaC),
              ore: x.durataMinuti / 60,
              minuti: x.durataMinuti,
            }),
          ).join('; '),
        })}
      </p>
    </div>
  );
}
