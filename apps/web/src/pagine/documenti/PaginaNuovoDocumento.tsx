import { Avviso, classiControllo, ContenitorePagina, IntestazionePagina, Scheda } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryCategorie, useNuovoDocumento } from '../../api/documenti.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/documenti/nuovo');
const classeCampo = classiControllo();

/** F-055: nuovo documento (aziendale o della sede corrente) con il file della prima versione. */
export function PaginaNuovoDocumento() {
  const { t } = useTranslation('documenti');
  const { tenantId } = rotta.useParams();
  const navigate = useNavigate();
  const { sede } = useSedeCorrente(tenantId);
  const categorie = useQuery(queryCategorie(tenantId));
  const salva = useNuovoDocumento(tenantId);
  const idCategoria = useId();
  const idFile = useId();
  const [titolo, setTitolo] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [aziendale, setAziendale] = useState(true);
  const [scadenza, setScadenza] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [tentato, setTentato] = useState(false);
  const attive = categorie.data?.categorie.filter((c) => c.attiva) ?? [];

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!titolo.trim() || !categoriaId || !file) return;
    salva.mutate(
      {
        titolo: titolo.trim(),
        categoriaId,
        sedeId: aziendale ? null : (sede?.id ?? null),
        scadenza: scadenza || null,
        note: note.trim() || null,
        file,
      },
      {
        onSuccess: (d) => {
          void navigate({
            to: '/t/$tenantId/documenti/$documentoId',
            params: { tenantId, documentoId: d.id },
          });
        },
      },
    );
  }

  const obbligatorio = (vuoto: boolean) =>
    tentato && vuoto ? <p className="text-sm text-tono-critico">{t('obbligatorio')}</p> : null;

  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina
        titolo={t('nuovo')}
        indietro={
          <Link
            to="/t/$tenantId/documenti"
            params={{ tenantId }}
            aria-label={t('torna')}
            className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      {attive.length === 0 && categorie.isSuccess ? (
        <Avviso tono="attenzione">
          <p>{t('primaCategoria')}</p>
        </Avviso>
      ) : null}
      <Scheda>
        <form noValidate onSubmit={invia} className="flex flex-col gap-4">
          <Campo
            etichetta={t('campoTitolo')}
            value={titolo}
            maxLength={200}
            errori={tentato && !titolo.trim() ? [t('obbligatorio')] : undefined}
            onChange={(e) => {
              setTitolo(e.target.value);
            }}
          />
          <div className="flex flex-col gap-1">
            <label htmlFor={idCategoria} className="font-medium">
              {t('categoria')}
            </label>
            <select
              id={idCategoria}
              className={classeCampo}
              value={categoriaId}
              onChange={(e) => {
                setCategoriaId(e.target.value);
              }}
            >
              <option value="">{t('scegli')}</option>
              {attive.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
            {obbligatorio(!categoriaId)}
          </div>
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 font-medium">{t('ambito')}</legend>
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
              <span>{t('tuttaAzienda')}</span>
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
                <span>{t('soloSede', { nome: sede.nome })}</span>
              </label>
            ) : null}
          </fieldset>
          <Campo
            etichetta={t('campoScadenza')}
            type="date"
            value={scadenza}
            onChange={(e) => {
              setScadenza(e.target.value);
            }}
          />
          <div className="flex flex-col gap-1">
            <label htmlFor={idFile} className="font-medium">
              {t('file')}
            </label>
            <input
              id={idFile}
              type="file"
              accept="application/pdf,image/*"
              className="min-h-tocco"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
              }}
            />
            {obbligatorio(!file)}
          </div>
          <Campo
            etichetta={t('note')}
            value={note}
            maxLength={1000}
            onChange={(e) => {
              setNote(e.target.value);
            }}
          />
          {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
          <InviaModulo
            inCorso={salva.isPending}
            testo={t('salva')}
            testoInCorso={t('caricamento')}
          />
        </form>
      </Scheda>
    </ContenitorePagina>
  );
}
