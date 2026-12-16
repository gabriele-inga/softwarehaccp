import type { GruppoOrganigramma, Organigramma, PersonaOrganigramma } from '@haccp/shared';
import {
  ContenitorePagina,
  IntestazionePagina,
  IntestazioneScheda,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { FileText, Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { queryOrganigramma } from '../../api/organigramma.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniPagina } from '../../componenti/elenco/AzioniPagina.js';
import { useEsportaPdf } from '../../componenti/elenco/useEsportaPdf.js';

const rotta = getRouteApi('/t/$tenantId/organigramma');
const data = (iso: string) => iso.split('-').reverse().join('/');

/**
 * F-227: organigramma generato da addetti, nomine dei Responsabili HACCP e ruoli nell'app.
 * Solo lettura: si cambia dalla pagina degli addetti. Il PDF serve anche per il manuale. F-270:
 * sedi affiancate, azioni nell'intestazione.
 */
export function PaginaOrganigramma() {
  const { t } = useTranslation('organigramma');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const dati = useQuery(queryOrganigramma(tenantId));
  const esporta = (contesto.data?.permessi.export.livello ?? 'nessuno') !== 'nessuno';
  const pdf = useEsportaPdf(tenantId);
  const o = dati.data;
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={o ? t('alGiorno', { data: data(o.data) }) : undefined}
        azioni={
          <AzioniPagina
            azioni={
              esporta
                ? [
                    {
                      id: 'pdf',
                      Icona: FileText,
                      etichetta: t('scaricaPdf'),
                      spiegazione: t('spiegazionePdf'),
                      disattivata: pdf.inCorso,
                      onScegli: () => {
                        pdf.chiedi({ tipo: 'organigramma' }, t('titolo'));
                      },
                    },
                  ]
                : []
            }
            aiuto={
              <Aiuto argomento={t('titolo')}>
                <p>{t('spiegazione')}</p>
              </Aiuto>
            }
          >
            <Pulsante asChild variante="secondario">
              <Link to="/t/$tenantId/impostazioni/addetti" params={{ tenantId }}>
                <Pencil aria-hidden="true" className="size-4" />
                {t('vaiAddetti')}
              </Link>
            </Pulsante>
          </AzioniPagina>
        }
      />
      {pdf.esito}
      {dati.error ? <AvvisoErrore errore={dati.error} /> : null}
      {o ? <Vista o={o} /> : null}
    </ContenitorePagina>
  );
}

function Vista({ o }: { o: Organigramma }) {
  const { t } = useTranslation('organigramma');
  const unaSede = o.sedi.length === 1;
  return (
    <>
      <Scheda role="region" aria-label={t('responsabileAziendale')}>
        <IntestazioneScheda titolo={t('responsabileAziendale')} />
        <Responsabile r={o.responsabileAziendale} />
        {o.senzaSede.length > 0 ? (
          <>
            <h3 className="border-t border-primario/10 pt-3 text-titolo-scheda">
              {t('senzaSede')}
            </h3>
            <Gruppi gruppi={o.senzaSede} affiancati />
          </>
        ) : null}
      </Scheda>
      {/* Con una sede sola la scheda prende tutta la riga e si affiancano le mansioni. */}
      <div className={unaSede ? '' : 'grid gap-4 md:grid-cols-2 md:items-start xl:grid-cols-3'}>
        {o.sedi.map((s) => (
          <Scheda key={s.id} role="region" aria-label={s.nome}>
            <IntestazioneScheda titolo={s.nome} />
            <div className="flex flex-col gap-0.5">
              <p className="text-sm text-neutro-600">{t('responsabileSede')}</p>
              <Responsabile r={s.responsabile} />
            </div>
            <div className="border-t border-primario/10 pt-3">
              {s.gruppi.length === 0 ? (
                <p className="text-neutro-600">{t('nessunAddetto')}</p>
              ) : (
                <Gruppi gruppi={s.gruppi} affiancati={unaSede} />
              )}
            </div>
          </Scheda>
        ))}
      </div>
    </>
  );
}

function Responsabile({ r }: { r: (PersonaOrganigramma & { dal: string }) | null }) {
  const { t } = useTranslation('organigramma');
  if (!r) return <p className="font-medium">{t('nonNominato')}</p>;
  return (
    <p>
      <span className="font-medium">{r.nome}</span>
      {r.mansione ? ` · ${r.mansione}` : ''} · {t('dal', { data: data(r.dal) })}
    </p>
  );
}

function Gruppi({
  gruppi,
  affiancati = false,
}: {
  gruppi: GruppoOrganigramma[];
  affiancati?: boolean;
}) {
  const { t } = useTranslation('organigramma');
  const { t: tp } = useTranslation('persone');
  return (
    <dl className={affiancati ? 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3' : 'flex flex-col gap-3'}>
      {gruppi.map((g) => (
        <div key={g.mansione ?? ''} className="flex flex-col gap-0.5">
          <dt className="text-sm font-semibold text-neutro-700">
            {g.mansione ?? t('mansioneNonIndicata')}
          </dt>
          {g.addetti.map((a) => (
            <dd key={a.addettoId}>
              {a.nome}
              <span className="text-sm text-neutro-600">
                {' · '}
                {a.ruolo ? tp(`ruoli.${a.ruolo}`) : t('senzaAccesso')}
              </span>
            </dd>
          ))}
        </div>
      ))}
    </dl>
  );
}
