import type { Fase } from '@haccp/shared';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useFasi } from '../../api/piano.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';
import { CampoAllegato, LinkAllegato } from '../compila/CampoAllegato.js';

const bottoneIcona =
  'flex size-12 items-center justify-center rounded-lg bg-superficie shadow-pulsante hover:bg-superficie-tenue disabled:opacity-40';

function ModuloFase({
  fase,
  fasi,
  operazioni,
  onFine,
}: {
  fase?: Fase;
  fasi: readonly Fase[];
  operazioni: ReturnType<typeof useFasi>;
  onFine?: () => void;
}) {
  const { t } = useTranslation('piano');
  const [nome, setNome] = useState(fase?.nome ?? '');
  const [codice, setCodice] = useState(fase?.codice ?? '');
  const [descrizione, setDescrizione] = useState(fase?.descrizione ?? '');
  const [precedenti, setPrecedenti] = useState<string[]>(fase?.precedenti ?? []);
  const altre = fasi.filter((f) => f.id !== fase?.id);
  function invia(e: FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return;
    operazioni.salva.mutate(
      { ...(fase ? { id: fase.id } : {}), nome: nome.trim(), codice, descrizione, precedenti },
      {
        onSuccess: () => {
          if (!fase) {
            setNome('');
            setCodice('');
            setDescrizione('');
            setPrecedenti([]);
          }
          onFine?.();
        },
      },
    );
  }
  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={fase ? t('modificaFase', { nome: fase.nome }) : t('nuovaFase')}
      className="flex flex-col gap-3"
    >
      <Campo
        etichetta={t('nomeFase')}
        value={nome}
        maxLength={160}
        onChange={(e) => {
          setNome(e.target.value);
        }}
      />
      <Campo
        etichetta={t('codiceFase')}
        value={codice}
        maxLength={20}
        onChange={(e) => {
          setCodice(e.target.value);
        }}
      />
      <Campo
        etichetta={t('descrizioneFase')}
        value={descrizione}
        maxLength={2000}
        onChange={(e) => {
          setDescrizione(e.target.value);
        }}
      />
      {altre.length > 0 ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 font-medium">{t('precedenti')}</legend>
          {altre.map((f) => (
            <label key={f.id} className="flex min-h-tocco items-center gap-3">
              <input
                type="checkbox"
                className="size-5"
                checked={precedenti.includes(f.id)}
                onChange={(e) => {
                  setPrecedenti((p) =>
                    e.target.checked ? [...p, f.id] : p.filter((x) => x !== f.id),
                  );
                }}
              />
              <span>{f.nome}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
      {operazioni.salva.error ? <AvvisoErrore errore={operazioni.salva.error} /> : null}
      <InviaModulo
        inCorso={operazioni.salva.isPending}
        testo={fase ? t('salvaFase') : t('aggiungiFase')}
        testoInCorso={t('salvataggio')}
      />
      {fase ? (
        <button
          type="button"
          className="min-h-tocco font-medium text-accento underline"
          onClick={onFine}
        >
          {t('annulla')}
        </button>
      ) : null}
    </form>
  );
}

/**
 * F-061: fasi di processo come diagramma testuale (frecce tra le fasi, predecessori indicati)
 * e diagramma di flusso caricato; modificabili solo nella bozza.
 */
export function Fasi({
  tenantId,
  versioneId,
  sedeId,
  fasi,
  diagrammaFileId,
  modificabile,
}: {
  tenantId: string;
  versioneId: string;
  sedeId: string | null;
  fasi: readonly Fase[];
  diagrammaFileId: string | null;
  modificabile: boolean;
}) {
  const { t } = useTranslation('piano');
  const operazioni = useFasi(tenantId, versioneId);
  const [inModifica, setInModifica] = useState<string | null>(null);
  const [daEliminare, setDaEliminare] = useState<string | null>(null);
  const nome = (id: string) => fasi.find((f) => f.id === id)?.nome ?? '';
  const sposta = (i: number, d: -1 | 1) => {
    const ids = fasi.map((f) => f.id);
    const [x] = ids.splice(i, 1);
    if (x) ids.splice(i + d, 0, x);
    operazioni.ordina.mutate(ids);
  };
  return (
    <section className="flex flex-col gap-3" aria-labelledby="titolo-fasi">
      <h2 id="titolo-fasi" className="text-titolo-sezione">
        {t('fasi')}
      </h2>
      {fasi.length === 0 ? <p className="text-neutro-600">{t('nessunaFase')}</p> : null}
      <ol className="flex flex-col items-stretch gap-1">
        {fasi.map((f, i) => (
          <li key={f.id} className="flex flex-col items-center gap-1">
            {i > 0 ? <ArrowDown aria-hidden="true" className="size-5 text-neutro-500" /> : null}
            <div className="flex w-full flex-col gap-1 rounded-lg bg-superficie shadow-scheda p-4">
              {inModifica === f.id ? (
                <ModuloFase
                  fase={f}
                  fasi={fasi}
                  operazioni={operazioni}
                  onFine={() => {
                    setInModifica(null);
                  }}
                />
              ) : (
                <>
                  <span className="font-semibold">
                    {f.codice ? `${f.codice} · ${f.nome}` : f.nome}
                  </span>
                  {f.descrizione ? <span className="text-sm">{f.descrizione}</span> : null}
                  {f.precedenti.length > 0 ? (
                    <span className="text-sm text-neutro-600">
                      {t('dopo', { fasi: f.precedenti.map(nome).join(', ') })}
                    </span>
                  ) : null}
                  {modificabile ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="min-h-tocco font-medium text-accento underline"
                        aria-label={t('modificaFase', { nome: f.nome })}
                        onClick={() => {
                          setInModifica(f.id);
                        }}
                      >
                        {t('modifica')}
                      </button>
                      <button
                        type="button"
                        className={bottoneIcona}
                        aria-label={t('su', { titolo: f.nome })}
                        disabled={i === 0 || operazioni.ordina.isPending}
                        onClick={() => {
                          sposta(i, -1);
                        }}
                      >
                        <ArrowUp aria-hidden="true" className="size-5" />
                      </button>
                      <button
                        type="button"
                        className={bottoneIcona}
                        aria-label={t('giu', { titolo: f.nome })}
                        disabled={i === fasi.length - 1 || operazioni.ordina.isPending}
                        onClick={() => {
                          sposta(i, 1);
                        }}
                      >
                        <ArrowDown aria-hidden="true" className="size-5" />
                      </button>
                      {daEliminare === f.id ? (
                        <button
                          type="button"
                          className="min-h-tocco font-semibold text-tono-critico underline"
                          onClick={() => {
                            operazioni.elimina.mutate(f.id);
                            setDaEliminare(null);
                          }}
                        >
                          {t('confermaElimina', { titolo: f.nome })}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="min-h-tocco font-medium text-accento underline"
                          aria-label={t('eliminaFase', { nome: f.nome })}
                          onClick={() => {
                            setDaEliminare(f.id);
                          }}
                        >
                          {t('elimina')}
                        </button>
                      )}
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </li>
        ))}
      </ol>
      {[operazioni.elimina.error, operazioni.ordina.error, operazioni.diagramma.error].map(
        (e, i) => (e ? <AvvisoErrore key={i} errore={e} /> : null),
      )}
      {modificabile ? (
        <div className="rounded-lg bg-superficie shadow-scheda p-4">
          <ModuloFase fasi={fasi} operazioni={operazioni} />
        </div>
      ) : null}
      <div className="flex flex-col gap-2 rounded-lg bg-superficie shadow-scheda p-4">
        <h3 className="font-semibold">{t('diagramma')}</h3>
        {diagrammaFileId ? (
          <LinkAllegato tenantId={tenantId} fileId={diagrammaFileId} testo={t('apriDiagramma')} />
        ) : (
          <p className="text-neutro-600">{t('nessunDiagramma')}</p>
        )}
        {modificabile ? (
          <>
            <CampoAllegato
              tenantId={tenantId}
              sedeId={sedeId}
              etichetta={diagrammaFileId ? t('sostituisciDiagramma') : t('caricaDiagramma')}
              valore={[]}
              onValore={(v) => {
                const ultimo = v.at(-1);
                if (ultimo) operazioni.diagramma.mutate(ultimo);
              }}
              funzionalita="piano"
            />
            {diagrammaFileId ? (
              <button
                type="button"
                className="min-h-tocco self-start font-medium text-accento underline"
                onClick={() => {
                  operazioni.diagramma.mutate(null);
                }}
              >
                {t('togliDiagramma')}
              </button>
            ) : null}
          </>
        ) : null}
      </div>
    </section>
  );
}
