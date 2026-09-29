/** DB di test proprio del worker (`<DB di test>_worker`), ricreato e migrato da zero a ogni esecuzione. */
import { creaSetupGlobale } from '@haccp/db/test/setup-globale';

export default creaSetupGlobale({ suffissoDb: 'worker' });
