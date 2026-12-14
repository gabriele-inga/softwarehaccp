import {
  CATEGORIE_CONSERVAZIONE,
  categoriePiuLungheDellAudit,
  MESI_MASSIMI_CONSERVAZIONE,
  type CategoriaConservazione,
  type Conservazione,
  type VoceConservazione,
} from '@haccp/shared';
import { Avviso, ContenitorePagina, IntestazionePagina, Scheda } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ErroreApi } from '../../api/errori.js';
import { queryConservazione, useSalvaConservazione } from '../../api/conservazione.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/conservazione');
const dataItaliana = (giorno: string) => giorno.split('-').reverse().join('/');
type Valori = Record<CategoriaConservazione, string>;

/** Testo vuoto = illimitata; altrimenti un intero 1–1200 (stessa regola dell'api). */
function mesiDa(testo: string): number | null | undefined {
  const s = testo.trim();
  if (s === '') return null;
  if (!/^\d+$/.test(s)) return undefined;
  const n = Number(s);
  return n >= 1 && n <= MESI_MASSIMI_CONSERVAZIONE ? n : undefined;
}

function Situazione({ voce }: { voce: VoceConservazione }) {
  const { t } = useTranslation('conservazione');
  const righe: string[] = [];
  if (voce.piuVecchio === null) righe.push(t('nessunDato'));
  else righe.push(t('piuVecchio', { data: dataItaliana(voce.piuVecchio) }));
  if (voce.limite === null) righe.push(t('senzaLimite'));
  else if (voce.oltre)
    righe.push(t('oltre', { count: voce.oltre, data: dataItaliana(voce.limite) }));
  else righe.push(t('nessunoOltre', { data: dataItaliana(voce.limite) }));
  return (
    <p
      className={
        voce.oltre ? 'text-sm font-medium text-tono-attenzione' : 'text-sm text-neutro-600'
      }
    >
      {righe.join(' ')}
    </p>
  );
}

function Modulo({ tenantId, dati }: { tenantId: string; dati: Conservazione }) {
  const { t } = useTranslation('conservazione');
  const salva = useSalvaConservazione(tenantId);
  const [valori, setValori] = useState<Valori>(
    () =>
      Object.fromEntries(
        dati.voci.map((v) => [v.categoria, v.mesi === null ? '' : String(v.mesi)]),
      ) as Valori,
  );
  const [tentato, setTentato] = useState(false);
  const mesi = CATEGORIE_CONSERVAZIONE.map((categoria) => ({
    categoria,
    mesi: mesiDa(valori[categoria] ?? ''),
  }));
  const validi = mesi.every((m) => m.mesi !== undefined);
  const auditCorto =
    validi &&
    categoriePiuLungheDellAudit(
      mesi as { categoria: CategoriaConservazione; mesi: number | null }[],
    ).length > 0;
  const erroreAuditServer =
    salva.error instanceof ErroreApi && salva.error.codice === 'CONSERVAZIONE_AUDIT_CORTA';

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!validi || auditCorto) return;
    salva.mutate({
      regole: mesi.map((m) => ({ categoria: m.categoria, mesi: m.mesi ?? null })),
    });
  }

  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-4">
      {dati.voci.map((voce) => {
        const c = voce.categoria;
        const nonValido = tentato && mesiDa(valori[c] ?? '') === undefined;
        return (
          <Scheda key={c} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h2 className="text-titolo-sezione">{t(`categorie.${c}.nome`)}</h2>
              <p className="text-sm text-neutro-600">{t(`categorie.${c}.descrizione`)}</p>
              {c === 'tracciabilita' ? (
                <p className="text-sm text-neutro-600">{t('categorie.tracciabilita.esempi')}</p>
              ) : null}
            </div>
            <Campo
              etichetta={t('mesi')}
              aria-label={t('mesiDi', { categoria: t(`categorie.${c}.nome`) })}
              aiuto={t('illimitata')}
              inputMode="numeric"
              name={c}
              value={valori[c] ?? ''}
              errori={nonValido ? [t('mesiNonValidi')] : undefined}
              onChange={(ev) => {
                setValori((v) => ({ ...v, [c]: ev.target.value }));
              }}
            />
            <Situazione voce={voce} />
          </Scheda>
        );
      })}
      {(tentato && auditCorto) || erroreAuditServer ? (
        <Avviso tono="attenzione" role="alert">
          <p>{t('auditCorto')}</p>
        </Avviso>
      ) : salva.error ? (
        <AvvisoErrore errore={salva.error} />
      ) : null}
      {salva.isSuccess ? <AvvisoOk>{t('salvato')}</AvvisoOk> : null}
      <InviaModulo inCorso={salva.isPending} testo={t('salva')} testoInCorso={t('salvataggio')} />
    </form>
  );
}

/**
 * F-106: durata di conservazione per categoria (vuoto = senza limite) e situazione dei dati
 * oltre il periodo. Solo Amministratore (capacità `export_completo`, verificata dall'api).
 * Nessuna cancellazione automatica.
 */
export function PaginaConservazione() {
  const { t } = useTranslation('conservazione');
  const { tenantId } = rotta.useParams();
  const dati = useQuery(queryConservazione(tenantId));
  const d = dati.data;
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={d ? t('calcolatoIl', { data: dataItaliana(d.calcolatoIl) }) : undefined}
        indietro={
          <Link
            to="/t/$tenantId/altro"
            params={{ tenantId }}
            aria-label={t('torna')}
            className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      <p className="text-neutro-600">{t('spiegazione')}</p>
      <Avviso>
        <p>{t('nessunaCancellazione')}</p>
      </Avviso>
      {dati.error ? <AvvisoErrore errore={dati.error} /> : null}
      {!d && !dati.error ? <p role="status">{t('caricamento')}</p> : null}
      {d ? <Modulo tenantId={tenantId} dati={d} /> : null}
    </ContenitorePagina>
  );
}
