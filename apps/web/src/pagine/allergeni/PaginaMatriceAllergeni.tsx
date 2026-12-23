import { ContenitorePagina, IntestazionePagina, Pulsante, Segmenti } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryMatriceAllergeni, queryMenuAllergeni } from '../../api/allergeni.js';
import { queryContesto } from '../../api/query.js';
import { ricercaAllergeni, type RicercaAllergeni } from '../ricette/ricerca.js';
import { MatriceAllergeni } from './MatriceAllergeni.js';
import { MenuAllergeni } from './MenuAllergeni.js';

const rotta = getRouteApi('/t/$tenantId/allergeni');
const VISTE = ['matrice', 'menu'] as const;

/**
 * F-303/F-320: allergeni delle ricette per banco e ristorazione. F-270: due viste della stessa
 * pagina, la matrice ricette × 14 allergeni e i menu con cartelli e schede da stampare.
 */
export function PaginaMatriceAllergeni() {
  const { t } = useTranslation('allergeni');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const [filtri, setFiltri] = useState<RicercaAllergeni>(rotta.useSearch());
  const cambia = (nuovi: Record<string, string>) => {
    const puliti = ricercaAllergeni({ ...filtri, ...nuovi });
    setFiltri(puliti);
    void navigate({ search: puliti, replace: true });
  };
  const contesto = useQuery(queryContesto(tenantId));
  const esporta = (contesto.data?.permessi.export.livello ?? 'nessuno') !== 'nessuno';
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.config_registri.livello ?? 'nessuno',
  );
  const vista = filtri.vista ?? 'matrice';
  // Stesse richieste delle due viste: qui servono solo per il conteggio sotto il titolo.
  const matrice = useQuery({
    ...queryMatriceAllergeni(tenantId, filtri.tipo ?? null),
    enabled: vista === 'matrice',
  });
  const menu = useQuery({ ...queryMenuAllergeni(tenantId), enabled: vista === 'menu' });
  const [nuovo, setNuovo] = useState(false);
  const quanti =
    vista === 'matrice'
      ? matrice.data && t('conteggio', { count: matrice.data.righe.length })
      : menu.data && t('menu.conteggio', { count: menu.data.menu.length });
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={vista === 'menu' ? t('titoloMenu') : t('titolo')}
        sottotitolo={
          <span role="status" className="tabular-nums">
            {quanti}
          </span>
        }
        azioni={
          scrive && vista === 'menu' ? (
            <Pulsante
              onClick={() => {
                setNuovo(true);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('menu.nuovo')}
            </Pulsante>
          ) : null
        }
      />
      <Segmenti
        etichetta={t('viste.etichetta')}
        opzioni={VISTE.map((v) => ({ valore: v, etichetta: t(`viste.${v}`) }))}
        valore={vista}
        onCambia={(v) => {
          cambia({ vista: v });
        }}
        className="w-full md:w-80"
      />
      {vista === 'matrice' ? (
        <MatriceAllergeni
          tenantId={tenantId}
          esporta={esporta}
          tipo={filtri.tipo ?? null}
          onTipo={(tipo) => {
            cambia({ tipo });
          }}
        />
      ) : (
        <MenuAllergeni
          tenantId={tenantId}
          scrive={scrive}
          esporta={esporta}
          nuovo={nuovo}
          onNuovoChiuso={() => {
            setNuovo(false);
          }}
        />
      )}
    </ContenitorePagina>
  );
}
