import {
  PROPOSTE_TIPI_EMERGENZA,
  RUOLI,
  type DatiTipoEmergenza,
  type Ruolo,
  type TipoEmergenza,
} from '@haccp/shared';
import { AreaTesto, Pulsante, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useTipiEmergenza } from '../../api/emergenze.js';
import { queryGravita } from '../../api/nc.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';

/** Quanti passi al massimo accetta un tipo (lo stesso limite dell'api). */
const MAX_PASSI = 30;

interface Modulo {
  nome: string;
  descrizione: string;
  passi: { testo: string; responsabile: string }[];
  contatti: string;
  gravitaId: string;
  ruoliAvviso: Ruolo[];
  tracciabilita: boolean;
  attivo: boolean;
}

const vuoto: Modulo = {
  nome: '',
  descrizione: '',
  passi: [],
  contatti: '',
  gravitaId: '',
  ruoliAvviso: ['responsabile_haccp'],
  tracciabilita: false,
  attivo: true,
};

const daTipo = (x: TipoEmergenza): Modulo => ({
  nome: x.nome,
  descrizione: x.descrizione ?? '',
  passi: x.passi.map((p) => ({ testo: p.testo, responsabile: p.responsabile ?? '' })),
  contatti: x.contatti ?? '',
  gravitaId: x.gravitaId ?? '',
  ruoliAvviso: x.ruoliAvviso,
  tracciabilita: x.tracciabilita,
  attivo: x.attivo,
});

const datiDi = (m: Modulo): DatiTipoEmergenza => ({
  nome: m.nome,
  descrizione: m.descrizione || null,
  passi: m.passi
    .filter((p) => p.testo.trim())
    .map((p) => ({ testo: p.testo, responsabile: p.responsabile || null })),
  contatti: m.contatti || null,
  gravitaId: m.gravitaId || null,
  ruoliAvviso: m.ruoliAvviso,
  tracciabilita: m.tracciabilita,
  attivo: m.attivo,
});

function Casella({
  etichetta,
  scelta,
  onCambia,
}: {
  etichetta: string;
  scelta: boolean;
  onCambia: (scelta: boolean) => void;
}) {
  return (
    <label className="flex min-h-tocco items-center gap-3 md:min-h-controllo md:text-sm">
      <input
        type="checkbox"
        className="size-5 shrink-0"
        checked={scelta}
        onChange={(e) => {
          onCambia(e.target.checked);
        }}
      />
      {etichetta}
    </label>
  );
}

/**
 * F-209, F-270: nuovo tipo di emergenza, o modifica di uno che c'è, nel pannello. Un tipo nuovo
 * può partire da una proposta, che porta solo il nome: i passi li scrive l'azienda.
 */
export function ModuloTipoEmergenza({
  tenantId,
  tipo,
  proposte,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  tipo: TipoEmergenza | undefined;
  /** Le proposte non ancora usate dall'azienda. */
  proposte: readonly (typeof PROPOSTE_TIPI_EMERGENZA)[number][];
  onChiudi: () => void;
  onSalvato: () => void;
}) {
  const { t } = useTranslation('emergenze');
  const { t: tr } = useTranslation('invito');
  const id = useId();
  const gravita = useQuery(queryGravita(tenantId));
  const { crea, modifica } = useTipiEmergenza(tenantId);
  const salva = tipo ? modifica : crea;
  const [m, setM] = useState(tipo ? daTipo(tipo) : vuoto);
  const [tentato, setTentato] = useState(false);
  const cambia = (d: Partial<Modulo>) => {
    setM((x) => ({ ...x, ...d }));
  };
  const cambiaPasso = (i: number, d: Partial<Modulo['passi'][number]>) => {
    cambia({ passi: m.passi.map((p, j) => (j === i ? { ...p, ...d } : p)) });
  };
  function invia() {
    setTentato(true);
    if (!m.nome.trim()) return;
    const dati = datiDi(m);
    if (tipo) modifica.mutate({ id: tipo.id, d: dati }, { onSuccess: onSalvato });
    else crea.mutate(dati, { onSuccess: onSalvato });
  }
  return (
    <PannelloModulo
      titolo={tipo ? t('tipi.modifica', { nome: tipo.nome }) : t('tipi.nuovo')}
      larghezza="larga"
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('tipi.salva')}
      azioneInCorso={t('tipi.salvataggio')}
      inCorso={salva.isPending}
      avviso={salva.error ? <AvvisoErrore errore={salva.error} /> : null}
    >
      <div className="grid gap-x-6 gap-y-4 lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          {!tipo && proposte.length > 0 ? (
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-proposta`} className="font-medium md:text-sm">
                {t('tipi.proposta')}
              </label>
              <Selezione
                id={`${id}-proposta`}
                aria-describedby={`${id}-aiuto-proposta`}
                defaultValue=""
                onChange={(e) => {
                  const p = proposte.find((x) => x.nome === e.target.value);
                  if (p) cambia({ nome: p.nome, tracciabilita: p.tracciabilita });
                }}
              >
                <option value="">{t('tipi.senzaProposta')}</option>
                {proposte.map((p) => (
                  <option key={p.nome} value={p.nome}>
                    {p.nome}
                  </option>
                ))}
              </Selezione>
              <p id={`${id}-aiuto-proposta`} className="text-sm text-neutro-600">
                {t('tipi.aiutoProposta')}
              </p>
            </div>
          ) : null}
          <Campo
            etichetta={t('tipi.nome')}
            value={m.nome}
            maxLength={100}
            required
            errori={tentato && !m.nome.trim() ? [t('tipi.nomeObbligatorio')] : undefined}
            onChange={(e) => {
              cambia({ nome: e.target.value });
            }}
          />
          <Campo
            etichetta={t('tipi.descrizione')}
            value={m.descrizione}
            maxLength={1000}
            onChange={(e) => {
              cambia({ descrizione: e.target.value });
            }}
          />
          <section aria-labelledby={`${id}-passi`} className="flex flex-col gap-3">
            <h3 id={`${id}-passi`} className="text-titolo-scheda">
              {t('passi')}
            </h3>
            {m.passi.map((p, i) => (
              <div
                key={i}
                className="flex items-start gap-2 rounded-md border border-bordo py-3 pr-1 pl-3"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  <Campo
                    etichetta={t('tipi.passo', { n: i + 1 })}
                    value={p.testo}
                    maxLength={500}
                    onChange={(e) => {
                      cambiaPasso(i, { testo: e.target.value });
                    }}
                  />
                  <Campo
                    etichetta={t('tipi.responsabilePasso', { n: i + 1 })}
                    value={p.responsabile}
                    maxLength={100}
                    onChange={(e) => {
                      cambiaPasso(i, { responsabile: e.target.value });
                    }}
                  />
                </div>
                <Pulsante
                  variante="fantasma"
                  aria-label={t('tipi.rimuoviPasso', { n: i + 1 })}
                  className="size-12 shrink-0 px-0 md:size-9 md:px-0"
                  onClick={() => {
                    cambia({ passi: m.passi.filter((_, j) => j !== i) });
                  }}
                >
                  <Trash2 aria-hidden="true" className="size-5 md:size-4" />
                </Pulsante>
              </div>
            ))}
            <Pulsante
              variante="secondario"
              className="self-start"
              disabled={m.passi.length >= MAX_PASSI}
              onClick={() => {
                cambia({ passi: [...m.passi, { testo: '', responsabile: '' }] });
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('tipi.aggiungiPasso')}
            </Pulsante>
          </section>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-contatti`} className="font-medium md:text-sm">
              {t('tipi.contatti')}
            </label>
            <AreaTesto
              id={`${id}-contatti`}
              rows={4}
              value={m.contatti}
              maxLength={2000}
              onChange={(e) => {
                cambia({ contatti: e.target.value });
              }}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-gravita`} className="font-medium md:text-sm">
              {t('tipi.gravita')}
            </label>
            <Selezione
              id={`${id}-gravita`}
              value={m.gravitaId}
              onChange={(e) => {
                cambia({ gravitaId: e.target.value });
              }}
            >
              <option value="">{t('tipi.nessunaGravita')}</option>
              {(gravita.data?.gravita ?? []).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nome}
                </option>
              ))}
            </Selezione>
          </div>
          <fieldset className="flex min-w-0 flex-col">
            <legend className="mb-1 font-medium md:text-sm">{t('tipi.ruoli')}</legend>
            {RUOLI.map((r) => (
              <Casella
                key={r}
                etichetta={tr(`ruoli.${r}`)}
                scelta={m.ruoliAvviso.includes(r)}
                onCambia={(scelta) => {
                  cambia({
                    ruoliAvviso: scelta
                      ? [...m.ruoliAvviso, r]
                      : m.ruoliAvviso.filter((x) => x !== r),
                  });
                }}
              />
            ))}
          </fieldset>
          <div className="flex flex-col border-t border-bordo pt-3">
            <Casella
              etichetta={t('tipi.tracciabilita')}
              scelta={m.tracciabilita}
              onCambia={(tracciabilita) => {
                cambia({ tracciabilita });
              }}
            />
            <Casella
              etichetta={t('tipi.attivo')}
              scelta={m.attivo}
              onCambia={(attivo) => {
                cambia({ attivo });
              }}
            />
          </div>
        </div>
      </div>
    </PannelloModulo>
  );
}
