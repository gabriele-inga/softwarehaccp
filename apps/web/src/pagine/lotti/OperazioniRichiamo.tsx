/**
 * F-270: le operazioni delicate della tracciabilità fino ai clienti, nel pannello laterale: aprire
 * una simulazione, un ritiro o un richiamo nel registro (F-244) e bloccare i lotti coinvolti
 * (F-206). Gli avvisi su che cosa succede restano in vista sopra i pulsanti e chi blocca deve
 * spuntare la conferma: senza, non parte nulla.
 */
import { TIPI_RICHIAMO, type AlberoTracciabilita, type TipoRichiamo } from '@haccp/shared';
import { Avviso, Pulsante } from '@haccp/ui';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRichiami } from '../../api/richiami.js';
import { useBloccoLotti, type OrigineAlbero } from '../../api/richiamo.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloConferma } from '../../componenti/elenco/PannelloConferma.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { CampoSelezione } from './comune-produzione.js';

/** Che cosa verrà bloccato, con la casella da spuntare prima di procedere. */
function AvvisoBlocco({
  testo,
  conferma,
  confermato,
  mancante,
  onCambia,
}: {
  testo: string;
  conferma: string;
  confermato: boolean;
  /** Si è provato a inviare senza la spunta: il focus torna qui. */
  mancante: boolean;
  onCambia: (confermato: boolean) => void;
}) {
  return (
    <Avviso tono="critico">
      <p>{testo}</p>
      <label className="mt-1 flex min-h-tocco items-center gap-3 font-semibold md:min-h-controllo">
        <input
          type="checkbox"
          checked={confermato}
          aria-invalid={mancante ? true : undefined}
          onChange={(e) => {
            onCambia(e.target.checked);
          }}
        />
        <span>{conferma}</span>
      </label>
    </Avviso>
  );
}

/** F-244: apre una simulazione, un ritiro o un richiamo da questo lotto e va al registro. */
export function ApriNelRegistro({
  tenantId,
  sedeId,
  origine,
  onChiudi,
}: {
  tenantId: string;
  sedeId: string;
  origine: OrigineAlbero;
  onChiudi: () => void;
}) {
  const { t } = useTranslation('richiami');
  const navigate = useNavigate();
  const { apri } = useRichiami(tenantId, sedeId);
  const [tipo, setTipo] = useState<TipoRichiamo>('simulazione');
  const [motivo, setMotivo] = useState('');
  const [confermato, setConfermato] = useState(false);
  const [tentato, setTentato] = useState(false);
  const blocca = tipo !== 'simulazione';
  function invia() {
    setTentato(true);
    if (!motivo.trim() || (blocca && !confermato)) return;
    apri.mutate(
      { tipo, ...origine, motivo: motivo.trim() },
      {
        onSuccess: (r) => {
          void navigate({
            to: '/t/$tenantId/richiami/$richiamoId',
            params: { tenantId, richiamoId: r.id },
          });
        },
      },
    );
  }
  return (
    <PannelloModulo
      titolo={t('apri')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('bottoneApri')}
      azioneInCorso={t('aperturaInCorso')}
      inCorso={apri.isPending}
      avviso={
        blocca || apri.error ? (
          <>
            {blocca ? (
              <AvvisoBlocco
                testo={t('conferma', { tipo: t(`tipi.${tipo}`) })}
                conferma={t('confermoApertura')}
                confermato={confermato}
                mancante={tentato && !confermato}
                onCambia={setConfermato}
              />
            ) : null}
            {apri.error ? <AvvisoErrore errore={apri.error} /> : null}
          </>
        ) : null
      }
    >
      <p className="text-sm text-neutro-600">{t('aiutoApri')}</p>
      <div className="flex flex-col gap-1">
        <CampoSelezione
          data-autofocus=""
          etichetta={t('tipo')}
          value={tipo}
          onChange={(v) => {
            setTipo(v as TipoRichiamo);
            // La conferma vale per il tipo letto, non per quello scelto dopo.
            setConfermato(false);
          }}
        >
          {TIPI_RICHIAMO.map((x) => (
            <option key={x} value={x}>
              {t(`tipi.${x}`)}
            </option>
          ))}
        </CampoSelezione>
        <p className="text-sm text-neutro-600">{t(`aiutoTipi.${tipo}`)}</p>
      </div>
      <Campo
        etichetta={t('motivo')}
        value={motivo}
        maxLength={500}
        required
        errori={tentato && !motivo.trim() ? [t('erroreMotivo')] : undefined}
        onChange={(e) => {
          setMotivo(e.target.value);
        }}
      />
    </PannelloModulo>
  );
}

/** F-206: blocco di tutti i lotti coinvolti ancora bloccabili, con il motivo. */
export function BloccoLotti({
  tenantId,
  sedeId,
  lotti,
  onChiudi,
  onBloccati,
}: {
  tenantId: string;
  sedeId: string;
  /** I lotti dell'albero che si possono ancora bloccare. */
  lotti: AlberoTracciabilita['riepilogo']['lotti'];
  onChiudi: () => void;
  onBloccati: (modificati: number) => void;
}) {
  const { t } = useTranslation('richiamo');
  const { bloccaTutti } = useBloccoLotti(tenantId, sedeId);
  const [motivo, setMotivo] = useState('');
  const [confermato, setConfermato] = useState(false);
  const [tentato, setTentato] = useState(false);
  function invia() {
    setTentato(true);
    if (!motivo.trim() || !confermato) return;
    bloccaTutti.mutate(
      {
        lotti: lotti.map((l) =>
          l.tipo === 'materia' ? { lottoId: l.id } : { lottoProduzioneId: l.id },
        ),
        motivo: motivo.trim(),
      },
      {
        onSuccess: (r) => {
          onBloccati(r.modificati);
        },
      },
    );
  }
  return (
    <PannelloModulo
      titolo={t('blocco')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('bloccaTutti', { n: lotti.length })}
      azioneInCorso={t('bloccoInCorso')}
      inCorso={bloccaTutti.isPending}
      avviso={
        <>
          <AvvisoBlocco
            testo={t('conferma', { n: lotti.length })}
            conferma={t('confermoBlocco')}
            confermato={confermato}
            mancante={tentato && !confermato}
            onCambia={setConfermato}
          />
          {bloccaTutti.error ? <AvvisoErrore errore={bloccaTutti.error} /> : null}
        </>
      }
    >
      <p className="text-sm text-neutro-600">{t('aiutoBlocco')}</p>
      <Campo
        data-autofocus=""
        etichetta={t('motivo')}
        value={motivo}
        maxLength={500}
        required
        errori={tentato && !motivo.trim() ? [t('erroreMotivo')] : undefined}
        onChange={(e) => {
          setMotivo(e.target.value);
        }}
      />
      <section className="flex flex-col gap-1.5 border-t border-primario/10 pt-4">
        <h3 className="text-titolo-scheda">{t('lottiDaBloccare')}</h3>
        <ul className="flex flex-col gap-1 text-sm">
          {lotti.map((l) => (
            <li key={l.id}>
              {l.tipo === 'materia'
                ? t('voceMateria', { materia: l.nome, codice: l.codice })
                : t('voceProduzione', { prodotto: l.nome, codice: l.codice })}
            </li>
          ))}
        </ul>
      </section>
    </PannelloModulo>
  );
}

/** Il lotto ricevuto aperto è bloccato: si dice subito e chi approva può sbloccarlo. */
export function LottoBloccato({
  tenantId,
  sedeId,
  lotto,
  sbloccabile,
}: {
  tenantId: string;
  sedeId: string;
  lotto: AlberoTracciabilita['origine'];
  sbloccabile: boolean;
}) {
  const { t } = useTranslation('richiamo');
  const { sbloccaLotto } = useBloccoLotti(tenantId, sedeId);
  const [chiede, setChiede] = useState(false);
  return (
    <>
      <Avviso tono="critico" className="print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>{t('stati.bloccato')}</p>
          {sbloccabile ? (
            <Pulsante
              variante="secondario"
              onClick={() => {
                setChiede(true);
              }}
            >
              {t('sblocca')}
            </Pulsante>
          ) : null}
        </div>
      </Avviso>
      {sbloccabile && chiede ? (
        <PannelloConferma
          titolo={t('sblocca')}
          descrizione={t('voceMateria', { materia: lotto.nome, codice: lotto.codice })}
          azione={t('sblocca')}
          inCorso={sbloccaLotto.isPending}
          errore={sbloccaLotto.error}
          onConferma={() => {
            sbloccaLotto.mutate(lotto.id);
          }}
          onChiudi={() => {
            setChiede(false);
          }}
        >
          <p>{t('confermaSblocco', { codice: lotto.codice })}</p>
        </PannelloConferma>
      ) : null}
    </>
  );
}
