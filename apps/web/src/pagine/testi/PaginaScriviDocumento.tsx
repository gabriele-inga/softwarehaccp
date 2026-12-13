import {
  contenutoDaModello,
  schemaContenutoTesto,
  schemaDettaglioDocumento,
  type ContenutoTesto,
  type ModelloDocumento,
} from '@haccp/shared';
import {
  Avviso,
  classiControllo,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { queryCategorie, useNuovoDocumento } from '../../api/documenti.js';
import { queryModelloDocumento } from '../../api/modelli-documento.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { salvaTestoVersione } from '../../api/testi-documento.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AnteprimaTesto } from './AnteprimaTesto.js';
import { fileDocx } from './docx.js';
import { contenutoDaSalvare, EditorTesto } from './EditorTesto.js';
import { stampaAnteprima } from './stampa.js';

const rotta = getRouteApi('/t/$tenantId/documenti/scrivi');
const classeCampo = classiControllo();
const chiaveBozza = (tenantId: string) => `haccp:bozza-testo:${tenantId}`;

interface BozzaLocale {
  titolo: string;
  contenuto: ContenutoTesto;
}

function leggiBozza(tenantId: string): BozzaLocale | null {
  try {
    const v = JSON.parse(
      localStorage.getItem(chiaveBozza(tenantId)) ?? 'null',
    ) as BozzaLocale | null;
    if (!v || typeof v.titolo !== 'string') return null;
    const c = schemaContenutoTesto.safeParse(v.contenuto);
    return c.success ? { titolo: v.titolo, contenuto: c.data } : null;
  } catch {
    return null;
  }
}

/**
 * F-238: nuovo documento scritto nel software (aziendale o della sede corrente). La bozza resta
 * sul dispositivo finché il documento non esiste; al salvataggio diventa la prima versione.
 * F-251: con `?modello=` il testo parte dalle sezioni del modello di documento (se non c'è già
 * una bozza sul dispositivo, che non si perde).
 */
export function PaginaScriviDocumento() {
  const { t } = useTranslation('testi');
  const { tenantId } = rotta.useParams();
  const { modello: modelloId } = rotta.useSearch();
  const [bozza] = useState(() => leggiBozza(tenantId));
  const modello = useQuery({
    ...queryModelloDocumento(tenantId, modelloId ?? ''),
    enabled: modelloId !== undefined && !bozza,
  });
  if (modelloId && !bozza && !modello.data) {
    return (
      <ContenitorePagina>
        <IntestazionePagina titolo={t('scrivi')} />
        {modello.error ? (
          <AvvisoErrore errore={modello.error} />
        ) : (
          <p aria-live="polite">{t('caricamentoModello')}</p>
        )}
      </ContenitorePagina>
    );
  }
  return (
    <ScriviDocumento
      tenantId={tenantId}
      bozza={bozza}
      modello={bozza ? null : (modello.data ?? null)}
      modelloIgnorato={modelloId !== undefined && bozza !== null}
    />
  );
}

function ScriviDocumento({
  tenantId,
  bozza,
  modello,
  modelloIgnorato,
}: {
  tenantId: string;
  bozza: BozzaLocale | null;
  modello: ModelloDocumento | null;
  modelloIgnorato: boolean;
}) {
  const { t } = useTranslation('testi');
  const { t: td } = useTranslation('documenti');
  const navigate = useNavigate();
  const { sede } = useSedeCorrente(tenantId);
  const categorie = useQuery(queryCategorie(tenantId));
  const nuovo = useNuovoDocumento(tenantId);
  const idCategoria = useId();
  const [titolo, setTitolo] = useState(bozza?.titolo ?? modello?.titolo ?? '');
  const [categoriaId, setCategoriaId] = useState(modello?.categoriaId ?? '');
  const [aziendale, setAziendale] = useState(true);
  const [contenuto, setContenuto] = useState<ContenutoTesto>(
    () => bozza?.contenuto ?? (modello ? contenutoDaModello(modello.sezioni) : { blocchi: [] }),
  );
  const [tentato, setTentato] = useState(false);
  const [errore, setErrore] = useState<unknown>(null);
  const [salvando, setSalvando] = useState(false);
  const attive = categorie.data?.categorie.filter((c) => c.attiva) ?? [];
  const sedeId = aziendale ? null : (sede?.id ?? null);

  // Bozza automatica sul dispositivo.
  useEffect(() => {
    const timer = setTimeout(() => {
      localStorage.setItem(
        chiaveBozza(tenantId),
        JSON.stringify({ titolo, contenuto: contenutoDaSalvare(contenuto) }),
      );
    }, 1000);
    return () => {
      clearTimeout(timer);
    };
  }, [tenantId, titolo, contenuto]);

  const finale = contenutoDaSalvare(contenuto);
  async function salva() {
    setTentato(true);
    if (!titolo.trim() || !categoriaId || finale.blocchi.length === 0) return;
    setSalvando(true);
    setErrore(null);
    try {
      const { file } = await fileDocx(tenantId, titolo.trim(), finale);
      const doc = await nuovo.mutateAsync({
        titolo: titolo.trim(),
        categoriaId,
        sedeId,
        scadenza: null,
        note: null,
        file,
      });
      const dettaglio = await api.get(
        `/t/${encodeURIComponent(tenantId)}/documenti/${encodeURIComponent(doc.id)}`,
        schemaDettaglioDocumento,
      );
      const prima = dettaglio.versioni.find((v) => v.numero === 1);
      if (prima) await salvaTestoVersione(tenantId, doc.id, finale, prima.id);
      localStorage.removeItem(chiaveBozza(tenantId));
      void navigate({
        to: '/t/$tenantId/documenti/$documentoId',
        params: { tenantId, documentoId: doc.id },
      });
    } catch (e) {
      setErrore(e);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <ContenitorePagina>
      <IntestazionePagina
        titolo={t('scrivi')}
        indietro={
          <Link
            to="/t/$tenantId/documenti"
            params={{ tenantId }}
            aria-label={t('tornaArchivio')}
            className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10 print:hidden"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      <p className="text-neutro-600 print:hidden">{t('spiegazione')}</p>
      {bozza ? (
        <Avviso>
          <p>{t('bozzaRipresa')}</p>
          {modelloIgnorato ? <p>{t('modelloIgnorato')}</p> : null}
        </Avviso>
      ) : null}
      {modello ? (
        <Avviso>
          <p>{t('daModello', { titolo: modello.titolo })}</p>
        </Avviso>
      ) : null}
      <div className="flex flex-col gap-4 print:hidden">
        <Campo
          etichetta={td('campoTitolo')}
          value={titolo}
          maxLength={200}
          errori={tentato && !titolo.trim() ? [td('obbligatorio')] : undefined}
          onChange={(e) => {
            setTitolo(e.target.value);
          }}
        />
        <div className="flex flex-col gap-1">
          <label htmlFor={idCategoria} className="font-medium">
            {td('categoria')}
          </label>
          <select
            id={idCategoria}
            className={classeCampo}
            value={categoriaId}
            onChange={(e) => {
              setCategoriaId(e.target.value);
            }}
          >
            <option value="">{td('scegli')}</option>
            {attive.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
          {tentato && !categoriaId ? (
            <p className="text-sm text-tono-critico">{td('obbligatorio')}</p>
          ) : null}
        </div>
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 font-medium">{td('ambito')}</legend>
          <label className="flex min-h-tocco items-center gap-3">
            <input
              type="radio"
              name="ambito"
              className="size-5"
              checked={aziendale}
              onChange={() => {
                setAziendale(true);
              }}
            />
            <span>{td('tuttaAzienda')}</span>
          </label>
          {sede ? (
            <label className="flex min-h-tocco items-center gap-3">
              <input
                type="radio"
                name="ambito"
                className="size-5"
                checked={!aziendale}
                onChange={() => {
                  setAziendale(false);
                }}
              />
              <span>{td('soloSede', { nome: sede.nome })}</span>
            </label>
          ) : null}
        </fieldset>
        <EditorTesto
          contenuto={contenuto}
          tenantId={tenantId}
          sedeId={sedeId}
          onChange={setContenuto}
        />
        <p className="text-sm text-neutro-600">{t('bozzaLocale')}</p>
      </div>
      <section aria-labelledby="anteprima-nuovo" className="flex flex-col gap-2">
        <h2 id="anteprima-nuovo" className="font-semibold print:hidden">
          {t('anteprima')}
        </h2>
        <Scheda>
          <div className="print:visible print:absolute print:inset-x-0 print:top-0">
            <AnteprimaTesto titolo={titolo} contenuto={finale} tenantId={tenantId} />
          </div>
        </Scheda>
      </section>
      {errore ? <AvvisoErrore errore={errore} /> : null}
      {tentato && finale.blocchi.length === 0 ? <p role="alert">{t('vuoto')}</p> : null}
      <div className="flex flex-wrap gap-2 print:hidden">
        <Pulsante disabled={salvando} onClick={() => void salva()}>
          {salvando ? t('salvataggio') : t('salvaNuovo')}
        </Pulsante>
        <Pulsante variante="secondario" onClick={stampaAnteprima}>
          {t('stampa')}
        </Pulsante>
      </div>
    </ContenitorePagina>
  );
}
