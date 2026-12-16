import type { MenuAllergeni as Menu } from '@haccp/shared';
import { Avviso, Badge } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { FileText, Pencil, Power, PowerOff, ScrollText, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryMenuAllergeni, useSalvaMenuAllergeni } from '../../api/allergeni.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga, type Azione } from '../../componenti/elenco/azioni.js';
import { BarraStrumenti } from '../../componenti/elenco/BarraStrumenti.js';
import { ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import {
  AttesaElenco,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { useEsportaPdf } from '../../componenti/elenco/useEsportaPdf.js';
import { IllustrazioneStampa } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { DettaglioMenu } from './DettaglioMenu.js';
import { EditorMenu } from './EditorMenu.js';

/**
 * F-320: menu (carta, banco, vetrina) con il cartello e la scheda allergeni in PDF, con data e
 * versione. Gli allergeni vengono dalle ricette; quando cambiano il menu va ristampato. F-270:
 * elenco con i PDF nella riga; i piatti con i loro allergeni nel pannello.
 */
export function MenuAllergeni({
  tenantId,
  scrive,
  esporta,
  nuovo,
  onNuovoChiuso,
}: {
  tenantId: string;
  scrive: boolean;
  esporta: boolean;
  /** «Nuovo menu» premuto nell'intestazione della pagina. */
  nuovo: boolean;
  onNuovoChiuso: () => void;
}) {
  const { t } = useTranslation('allergeni');
  const menu = useQuery(queryMenuAllergeni(tenantId));
  const salva = useSalvaMenuAllergeni(tenantId);
  const pdf = useEsportaPdf(tenantId);
  const [cerca, setCerca] = useState('');
  const [aperto, setAperto] = useState<string | null>(null);
  const [modifica, setModifica] = useState<Menu | null>(null);
  const [esito, setEsito] = useState<string | null>(null);
  const tutti = menu.data?.menu;
  const voci = tutti?.filter((m) => contiene(cerca, [m.nome, ...m.piatti.map((p) => p.nome)]));
  const daRistampare = tutti?.filter((m) => m.attivo && m.daRistampare) ?? [];
  const inVista = tutti?.find((m) => m.id === aperto);

  const versione = (m: Menu) =>
    m.stampatoIl
      ? t('menu.versione', {
          n: m.versione,
          data: new Date(m.stampatoIl).toLocaleDateString('it-IT'),
        })
      : t('menu.maiStampato');
  const piatti = (m: Menu) => m.piatti.map((p) => p.nome).join(', ') || t('menu.vuoto');
  const stato = (m: Menu) => (
    <span className="flex flex-wrap gap-1 empty:hidden">
      {m.daRistampare ? (
        <Badge tono="attenzione" icona={<TriangleAlert className="size-3.5" />}>
          {t('menu.ristampaBreve')}
        </Badge>
      ) : null}
      {m.attivo ? null : <Badge>{t('menu.disattivatoBreve')}</Badge>}
    </span>
  );
  const stampe = (m: Menu): Azione[] =>
    esporta
      ? (['cartello', 'scheda'] as const).map((formatoAllergeni) => {
          const nome = t(`menu.${formatoAllergeni}Di`, { nome: m.nome });
          return {
            id: formatoAllergeni,
            Icona: formatoAllergeni === 'cartello' ? FileText : ScrollText,
            etichetta: t(`menu.${formatoAllergeni}`),
            nome,
            spiegazione: t(`menu.spiegazioni.${formatoAllergeni}`),
            disattivata: pdf.inCorso,
            onScegli: () => {
              pdf.chiedi({ tipo: 'allergeni_menu', menuId: m.id, formatoAllergeni }, nome);
            },
          };
        })
      : [];
  const gestione = (m: Menu): Azione[] =>
    scrive
      ? [
          {
            id: 'modifica',
            Icona: Pencil,
            etichetta: t('menu.modifica'),
            nome: t('menu.modificaDi', { nome: m.nome }),
            onScegli: () => {
              setEsito(null);
              setModifica(m);
            },
          },
          {
            id: 'stato',
            Icona: m.attivo ? PowerOff : Power,
            etichetta: m.attivo ? t('menu.disattiva') : t('menu.riattiva'),
            nome: t(m.attivo ? 'menu.disattivaDi' : 'menu.riattivaDi', { nome: m.nome }),
            disattivata: salva.isPending,
            onScegli: () => {
              setEsito(null);
              salva.mutate({ id: m.id, attivo: !m.attivo });
            },
          },
        ]
      : [];
  const azioni = (m: Menu) => {
    const pdfDelMenu = stampe(m);
    return (
      <AzioniRiga
        nome={m.nome}
        principali={pdfDelMenu.slice(0, 1)}
        altre={[...pdfDelMenu.slice(1), ...gestione(m)]}
      />
    );
  };
  const salvato = (nome: string) => {
    setModifica(null);
    onNuovoChiuso();
    setEsito(t('menu.salvato', { nome }));
  };

  return (
    <>
      <BarraStrumenti
        ricerca={{ etichetta: t('menu.cerca'), valore: cerca, onCambia: setCerca }}
        aiuto={
          <Aiuto argomento={t('menu.titolo')}>
            <p>{t('menu.spiegazione')}</p>
          </Aiuto>
        }
      />
      {esito ? <AvvisoOk>{esito}</AvvisoOk> : null}
      {pdf.esito}
      {daRistampare.length > 0 ? (
        <Avviso tono="attenzione">
          <p>
            {t('menu.daRistampareElenco', { elenco: daRistampare.map((m) => m.nome).join(', ') })}
          </p>
        </Avviso>
      ) : null}
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      {menu.error ? <AvvisoErrore errore={menu.error} /> : null}
      {menu.isPending ? <AttesaElenco /> : null}
      {tutti?.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazioneStampa className="w-20 shrink-0 md:w-24" />}
          titolo={t('menu.nessuno')}
          testo={t('menu.vuotoElenco')}
        />
      ) : voci?.length === 0 ? (
        <ElencoVuoto titolo={t('menu.nessunoConRicerca')} testo={t('menu.senzaRisultati')} />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('menu.titolo')}
          voci={voci}
          chiave={(m) => m.id}
          colonne={[
            {
              id: 'nome',
              titolo: t('menu.colonne.nome'),
              className: 'w-72',
              cella: (m) => (
                <button
                  type="button"
                  className={classeApriInTabella}
                  aria-label={t('menu.apriDi', { nome: m.nome })}
                  aria-haspopup="dialog"
                  onClick={() => {
                    setAperto(m.id);
                  }}
                >
                  {m.nome}
                </button>
              ),
            },
            { id: 'piatti', titolo: t('menu.colonne.piatti'), cella: piatti },
            {
              id: 'versione',
              titolo: t('menu.colonne.versione'),
              className: 'w-60 tabular-nums',
              cella: versione,
            },
            { id: 'stato', titolo: t('menu.colonne.stato'), className: 'w-36', cella: stato },
          ]}
          riga={(m) => (
            <ContenutoRiga
              nome={m.nome}
              stato={m.daRistampare || !m.attivo ? stato(m) : null}
              dati={[versione(m)]}
            >
              <span className="text-sm text-neutro-700">{piatti(m)}</span>
            </ContenutoRiga>
          )}
          apri={(m, proprieta) => (
            <button
              type="button"
              aria-label={t('menu.apriDi', { nome: m.nome })}
              aria-haspopup="dialog"
              onClick={() => {
                setAperto(m.id);
              }}
              {...proprieta}
            />
          )}
          onApri={(m) => {
            setAperto(m.id);
          }}
          {...(scrive || esporta ? { azioni } : {})}
        />
      ) : null}
      {inVista ? (
        <DettaglioMenu
          m={inVista}
          versione={versione(inVista)}
          onChiudi={() => {
            setAperto(null);
          }}
          onModifica={
            scrive
              ? () => {
                  setAperto(null);
                  setEsito(null);
                  setModifica(inVista);
                }
              : undefined
          }
        />
      ) : null}
      {nuovo || modifica ? (
        <EditorMenu
          key={modifica?.id ?? 'nuovo'}
          tenantId={tenantId}
          iniziale={modifica}
          onChiudi={() => {
            setModifica(null);
            onNuovoChiuso();
          }}
          onSalvato={salvato}
        />
      ) : null}
    </>
  );
}
