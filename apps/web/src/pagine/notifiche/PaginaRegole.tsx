import { CANALI_NOTIFICA, EVENTI_NOTIFICA, type EventoNotifica, type Regola } from '@haccp/shared';
import { Badge, ContenitorePagina, IntestazionePagina, Segmenti } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Pencil, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFunzione } from '../../api/funzioni.js';
import { queryRegole, useRegole } from '../../api/regole-notifica.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga } from '../../componenti/elenco/azioni.js';
import { BarraStrumenti } from '../../componenti/elenco/BarraStrumenti.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { useNumeri } from '../../componenti/numeri.js';
import { CellaVuota, ElencoVuoto, TabellaElenco } from '../../componenti/elenco/TabellaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { useRicercaElenco } from '../ricerca-elenco.js';
import { SoloSeConsentita } from '../../componenti/SoloSeConsentita.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/notifiche');
const RUOLI = ['admin', 'responsabile_haccp', 'dipendente', 'consulente', 'auditor'] as const;
type Ruolo = (typeof RUOLI)[number];
type DefEvento = (typeof EVENTI_NOTIFICA)[number];
interface Voce {
  e: DefEvento;
  r: Regola | undefined;
}

function ModuloRegola({
  tenantId,
  evento,
  sedeId,
  regola,
  predefiniti,
  anticipo,
  inMinuti,
  ambito,
  onChiudi,
  onSalvata,
}: {
  tenantId: string;
  evento: EventoNotifica;
  sedeId: string | null;
  regola: Regola | undefined;
  predefiniti: readonly string[];
  anticipo: boolean;
  inMinuti: boolean;
  /** Per chi vale la regola: tutta l'azienda o una sede. */
  ambito: string;
  onChiudi: () => void;
  onSalvata: () => void;
}) {
  const { t } = useTranslation('regoleNotifica');
  const op = useRegole(tenantId);
  const [ruoli, setRuoli] = useState<string[]>(regola?.ruoli ?? [...predefiniti]);
  const [canali, setCanali] = useState<string[]>(regola?.canali ?? ['in_app']);
  // F-094: il canale push solo se il piano lo include (il server risponde comunque 403).
  const conPush = useFunzione(tenantId, 'notifiche_push') === true;
  const canaliVisibili = CANALI_NOTIFICA.filter(
    (c) => c !== 'push' || conPush || regola?.canali.includes('push'),
  );
  const unita = inMinuti ? 1 : 1440;
  const [giorni, setGiorni] = useState(
    regola?.anticipoMinuti ? String(Math.floor(regola.anticipoMinuti / unita)) : '',
  );
  const [attiva, setAttiva] = useState(regola?.attiva ?? true);
  const alterna = (l: string[], x: string, si: boolean) =>
    si ? [...l, x] : l.filter((y) => y !== x);
  const giorniLetto = useNumeri().leggi(giorni, {
    decimali: 0,
    negativi: false,
    zero: false,
    massimo: 999,
  });
  function invia() {
    if (anticipo && giorniLetto.errore) return;
    op.salva.mutate(
      {
        sedeId,
        evento,
        ruoli: ruoli as Regola['ruoli'],
        utenti: regola?.utenti ?? [],
        canali: (canali.length > 0 ? canali : ['in_app']) as Regola['canali'],
        anticipoMinuti:
          anticipo && giorniLetto.valore !== null
            ? Math.min(giorniLetto.valore * unita, 525_600)
            : null,
        attiva,
      },
      { onSuccess: onSalvata },
    );
  }
  return (
    <PannelloModulo
      titolo={t('modificaDi', { evento: t(`eventi.${evento}`) })}
      descrizione={ambito}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salva')}
      azioneInCorso={t('salvataggio')}
      inCorso={op.salva.isPending}
      avviso={op.salva.error ? <AvvisoErrore errore={op.salva.error} /> : null}
    >
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-medium md:text-sm">{t('ruoli')}</legend>
        {RUOLI.map((r) => (
          <label key={r} className="flex min-h-tocco items-center gap-3">
            <input
              type="checkbox"
              className="size-5"
              checked={ruoli.includes(r)}
              onChange={(e) => {
                setRuoli((l) => alterna(l, r, e.target.checked));
              }}
            />
            <span>{t(`ruoliNomi.${r}`)}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-medium md:text-sm">{t('canali')}</legend>
        {canaliVisibili.map((c) => (
          <label key={c} className="flex min-h-tocco items-center gap-3">
            <input
              type="checkbox"
              className="size-5"
              checked={canali.includes(c)}
              onChange={(e) => {
                setCanali((l) => alterna(l, c, e.target.checked));
              }}
            />
            <span>{t(`canaliNomi.${c}`)}</span>
          </label>
        ))}
      </fieldset>
      {anticipo ? (
        <Campo
          etichetta={inMinuti ? t('anticipoMinuti') : t('anticipo')}
          aiuto={t('aiutoAnticipo')}
          inputMode="numeric"
          value={giorni}
          maxLength={6}
          errori={giorniLetto.errore ? [giorniLetto.errore] : undefined}
          onChange={(e) => {
            setGiorni(e.target.value);
          }}
        />
      ) : null}
      <label className="flex min-h-tocco items-center gap-3">
        <input
          type="checkbox"
          className="size-5"
          checked={attiva}
          onChange={(e) => {
            setAttiva(e.target.checked);
          }}
        />
        <span>{t('attiva')}</span>
      </label>
    </PannelloModulo>
  );
}

/**
 * F-067: regole di notifica per evento, aziendali o della sede corrente (che prevale). F-270:
 * tabella degli eventi con barra strumenti, la regola si modifica nel pannello.
 */
function Regole() {
  const { t } = useTranslation('regoleNotifica');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const regole = useQuery(queryRegole(tenantId));
  const op = useRegole(tenantId);
  const navigate = rotta.useNavigate();
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const { cerca } = filtri;
  const ambito = filtri.stato === 'sede' ? 'sede' : 'azienda';
  const [inModifica, setInModifica] = useState<Voce | null>(null);
  const [esito, setEsito] = useState<string | null>(null);
  const sedeId = ambito === 'sede' ? (sede?.id ?? null) : null;
  const nomeAmbito = sedeId ? t('soloSede', { nome: sede?.nome ?? '' }) : t('tuttaAzienda');
  const nomeDi = (e: DefEvento) => t(`eventi.${e.evento}`);
  const voci: Voce[] = EVENTI_NOTIFICA.filter((e) => contiene(cerca, [nomeDi(e)])).map((e) => ({
    e,
    r: regole.data?.regole.find((x) => x.evento === e.evento && x.sedeId === sedeId),
  }));
  const destinatari = ({ e, r }: Voce) => {
    if (!r && 'soloConRegola' in e) return t('soloConRegola');
    if (r && !r.attiva) return t('disattivata');
    const ruoli = ((r?.ruoli ?? e.predefiniti) as readonly Ruolo[])
      .map((x) => t(`ruoliNomi.${x}`))
      .join(', ');
    return ruoli || t('nessunRuolo');
  };
  const anticipo = ({ e, r }: Voce) =>
    r?.anticipoMinuti
      ? 'anticipoInMinuti' in e
        ? t('anticipoMinutiN', { count: r.anticipoMinuti })
        : t('anticipoGiorni', { count: Math.floor(r.anticipoMinuti / 1440) })
      : null;
  const canali = ({ r }: Voce) => r?.canali.map((c) => t(`canaliNomi.${c}`)).join(', ');
  const apri = (v: Voce) => {
    setEsito(null);
    setInModifica(v);
  };
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          <span role="status">{`${nomeAmbito} · ${t('conteggio', { count: voci.length })}`}</span>
        }
      />
      <BarraStrumenti
        ricerca={{
          etichetta: t('cerca'),
          valore: filtri.cerca,
          onCambia: (cerca) => {
            filtri.cambia({ cerca });
          },
        }}
        filtri={
          sede ? (
            <Segmenti
              etichetta={t('ambito')}
              opzioni={[
                { valore: 'azienda', etichetta: t('tuttaAzienda') },
                { valore: 'sede', etichetta: t('soloSede', { nome: sede.nome }) },
              ]}
              valore={ambito}
              onCambia={(a) => {
                filtri.cambia({ stato: a === 'sede' ? a : '' });
              }}
            />
          ) : undefined
        }
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
          </Aiuto>
        }
      />
      {esito ? <AvvisoOk>{esito}</AvvisoOk> : null}
      {regole.error ? <AvvisoErrore errore={regole.error} /> : null}
      {op.elimina.error ? <AvvisoErrore errore={op.elimina.error} /> : null}
      {voci.length === 0 ? (
        <ElencoVuoto titolo={t('nessunEvento')} testo={t('cambiaRicerca')} />
      ) : (
        <TabellaElenco
          etichetta={t('titolo')}
          voci={voci}
          chiave={({ e }) => e.evento}
          colonne={[
            {
              id: 'evento',
              titolo: t('colonne.evento'),
              cella: ({ e }) => <CellaNome nome={nomeDi(e)} />,
            },
            { id: 'destinatari', titolo: t('colonne.destinatari'), cella: destinatari },
            {
              id: 'canali',
              titolo: t('canali'),
              className: 'w-40',
              cella: (v) => canali(v) ?? <CellaVuota />,
            },
            {
              id: 'anticipo',
              titolo: t('colonne.anticipo'),
              className: 'w-44',
              cella: (v) => anticipo(v) ?? <CellaVuota />,
            },
            {
              id: 'stato',
              titolo: t('regola'),
              className: 'w-48',
              cella: ({ r }) => (
                <Badge tono={r ? 'info' : 'neutro'}>{r ? t('propria') : t('predefinita')}</Badge>
              ),
            },
          ]}
          riga={(v) => (
            <ContenutoRiga
              nome={nomeDi(v.e)}
              dati={[
                `${v.r ? t('regola') : t('predefinita')}: ${destinatari(v)}`,
                anticipo(v),
                canali(v),
              ]}
            />
          )}
          apri={(v, proprieta) => (
            <button
              type="button"
              aria-label={t('modificaDi', { evento: nomeDi(v.e) })}
              onClick={() => {
                apri(v);
              }}
              {...proprieta}
            />
          )}
          onApri={apri}
          azioni={(v, forma) => {
            const r = v.r;
            const azioni = [
              ...(forma === 'tabella'
                ? [
                    {
                      id: 'modifica',
                      Icona: Pencil,
                      etichetta: t('modifica'),
                      nome: t('modificaDi', { evento: nomeDi(v.e) }),
                      onScegli: () => {
                        apri(v);
                      },
                    },
                  ]
                : []),
              ...(r
                ? [
                    {
                      id: 'ripristina',
                      Icona: RotateCcw,
                      etichetta: t('ripristina'),
                      nome: t('ripristinaDi', { evento: nomeDi(v.e) }),
                      disattivata: op.elimina.isPending,
                      onScegli: () => {
                        setEsito(null);
                        op.elimina.mutate(r.id);
                      },
                    },
                  ]
                : []),
            ];
            return azioni.length > 0 ? <AzioniRiga nome={nomeDi(v.e)} principali={azioni} /> : null;
          }}
        />
      )}
      {inModifica ? (
        <ModuloRegola
          tenantId={tenantId}
          evento={inModifica.e.evento}
          sedeId={sedeId}
          regola={inModifica.r}
          predefiniti={inModifica.e.predefiniti}
          anticipo={inModifica.e.anticipo}
          inMinuti={'anticipoInMinuti' in inModifica.e}
          ambito={nomeAmbito}
          onChiudi={() => {
            setInModifica(null);
          }}
          onSalvata={() => {
            setInModifica(null);
            setEsito(t('salvata', { evento: nomeDi(inModifica.e) }));
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}

/** F-403 (B-23): chi non ha i permessi per la pagina legge perché, invece di un errore 403. */
export function PaginaRegole() {
  const { tenantId } = rotta.useParams();
  return (
    <SoloSeConsentita tenantId={tenantId} pagina="/t/$tenantId/impostazioni/notifiche">
      <Regole />
    </SoloSeConsentita>
  );
}
