/** DB di test proprio dell'api (`<DB di test>_api`), ricreato e migrato da zero a ogni esecuzione. */
import { creaSetupGlobale } from '@haccp/db/test/setup-globale';

export default creaSetupGlobale({ suffissoDb: 'api' });
