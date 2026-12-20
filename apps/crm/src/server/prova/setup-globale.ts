/**
 * F-343: database di prova proprio del CRM (`<DB di test>_crm`), ricreato e migrato da zero a
 * ogni esecuzione, come quelli di `packages/db` e `apps/api`. Ruoli del CRM senza accesso: le
 * prove si collegano «come» `crm_app` e `crm_ops` con `connessioneCome` (vedi `aiuti.ts`).
 */
import { creaSetupGlobale } from '@haccp/db/test/setup-globale';

export default creaSetupGlobale({ suffissoDb: 'crm' });
