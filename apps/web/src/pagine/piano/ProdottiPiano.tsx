import { formattaData, type ProdottoPiano } from '@haccp/shared';
import { Avviso } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ChefHat } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { queryProdottiPiano } from '../../api/prodotti-piano.js';
import { SchedaElenco } from '../../componenti/SchedaElenco.js';
import type { testiPiano } from '../../i18n/it/piano.js';
import { ANCORE } from './comune.js';

/**
 * F-330: descrizione dei prodotti finiti nel piano (schede di F-322). Le versioni approvate
 * mostrano le schede congelate all'approvazione; le altre quelle attuali delle ricette.
 * F-331: ogni prodotto apre la scheda completa presa dalla versione (le stesse voci del PDF del
 * piano, `pdf-templates/src/prodotti-finiti.ts`), in sola lettura: per una versione approvata è
 * quella firmata, non quella di oggi delle ricette.
 */
export function ProdottiPiano({ tenantId, versioneId }: { tenantId: string; versioneId: string }) {
  const { t } = useTranslation('prodottiPiano');
  const q = useQuery(queryProdottiPiano(tenantId, versioneId));
  const d = q.data;
  const prodotti = d?.prodotti ?? [];
  const daCompilare = prodotti.filter((p) => p.aggiornatoIl === null).length;
  const incompleti = prodotti.filter((p) => !p.completo).length;
  return (
    <div id={ANCORE.prodotti} className="scroll-mt-24">
      <SchedaElenco
        titolo={t('titolo')}
        Icona={ChefHat}
        conteggio={prodotti.length}
        inAttesa={q.isPending}
        errore={q.error}
      >
        <div className="flex flex-col gap-2 px-4 py-3">
          {d ? (
            <p className="text-sm text-neutro-600">{t(d.congelati ? 'congelati' : 'attuali')}</p>
          ) : null}
          {d && d.prodotti === null ? <p>{t('assenti')}</p> : null}
          {d?.prodotti?.length === 0 ? <Avviso tono="attenzione">{t('nessuno')}</Avviso> : null}
          {daCompilare > 0 ? (
            <Avviso tono="attenzione">{t('daCompilare', { count: daCompilare })}</Avviso>
          ) : null}
          {incompleti > 0 ? (
            <Avviso tono="attenzione">{t('allergeniIncompleti', { count: incompleti })}</Avviso>
          ) : null}
          {prodotti.length > 0 ? (
            <ul className="flex flex-col">
              {prodotti.map((p) => (
                <li key={p.nome} className="flex flex-col gap-0.5 border-t border-primario/10 pt-2">
                  <span className="font-medium">{p.nome}</span>
                  <span className="text-sm">
                    {t('allergeni', {
                      elenco:
                        p.contiene.length > 0
                          ? p.contiene.join(', ')
                          : t(p.completo ? 'nessunAllergene' : 'allergeniDaCompletare'),
                    })}
                  </span>
                  <span className="text-sm">
                    {t('usoPrevisto', { testo: p.campi.usoPrevisto ?? t('daCompletare') })}
                  </span>
                  <SchedaCompleta p={p} congelata={d?.congelati ?? false} />
                </li>
              ))}
            </ul>
          ) : null}
          <Link
            to="/t/$tenantId/impostazioni/ricette"
            params={{ tenantId }}
            className="flex min-h-tocco items-center self-start font-medium text-accento underline md:min-h-9 md:text-sm"
          >
            {t(d?.congelati ? 'modifica' : 'apriRicette')}
          </Link>
        </div>
      </SchedaElenco>
    </div>
  );
}

type VoceScheda = keyof (typeof testiPiano)['prodottiPiano']['voci'];

/** F-331: scheda completa di un prodotto, dallo snapshot della versione; nessun campo modificabile. */
function SchedaCompleta({ p, congelata }: { p: ProdottoPiano; congelata: boolean }) {
  const { t } = useTranslation('prodottiPiano');
  const manca = t('daCompletare');
  const testo = (x: string | null | undefined) => (x && x.trim() !== '' ? x : null);
  const e = p.etichetta;
  const giorni = e?.giorniDurata ?? null;
  const durata =
    giorni === null
      ? null
      : e?.tipoData
        ? t('giorniTipo', { n: giorni, tipo: t(`tipiData.${e.tipoData}`) })
        : t('giorni', { n: giorni });
  const allergeni =
    p.contiene.length > 0 ? p.contiene.join(', ') : p.completo ? t('nessunAllergene') : null;
  const voci: [VoceScheda, string | null, string?][] = [
    ['origineMaterie', testo(p.campi.origineMaterie)],
    ['composizione', p.ingredienti.length > 0 ? p.ingredienti.join(', ') : null],
    [
      'allergeniScheda',
      allergeni !== null && p.tracce.length > 0
        ? t('tracce', { elenco: allergeni, tracce: p.tracce.join(', ') })
        : allergeni,
    ],
    ['caratteristiche', testo(p.campi.caratteristiche)],
    ['trasformazione', testo(p.campi.trasformazione)],
    ['confezionamento', testo(p.campi.confezionamento)],
    ['distribuzione', testo(p.campi.distribuzione) ?? testo(e?.conservazione)],
    ['durata', durata],
    ['istruzioniUso', testo(e?.istruzioniUso), t('nessunaVoce')],
    ['criteri', testo(p.campi.criteri)],
    ['usoPrevisto', testo(p.campi.usoPrevisto)],
    ['consumatori', testo(p.campi.consumatori)],
    [
      'aggiornata',
      p.aggiornatoIl ? formattaData(new Date(p.aggiornatoIl)) : null,
      t('maiCompilata'),
    ],
  ];
  return (
    <details>
      <summary className="flex min-h-tocco cursor-pointer items-center font-medium text-accento underline md:min-h-9 md:text-sm">
        {t('apriScheda', { nome: p.nome })}
      </summary>
      <div className="flex flex-col gap-2 pt-1 pb-3">
        <p className="text-sm text-neutro-600">
          {t(congelata ? 'soloLetturaCongelata' : 'soloLettura')}
        </p>
        <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          {voci.map(([chiave, valore, vuoto]) => (
            <div key={chiave} className="contents">
              <dt className="font-medium text-neutro-600">{t(`voci.${chiave}`)}</dt>
              <dd
                className={valore === null && !vuoto ? 'italic text-tono-critico' : 'break-words'}
              >
                {valore ?? vuoto ?? manca}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </details>
  );
}
