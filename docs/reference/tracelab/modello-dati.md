# TraceLab — Modello dati dedotto dalle API

Letto il 2026-12-11 dalle risposte delle API REST del portale (GET, sola lettura, azienda dimostrativa). Nomi dei campi come li espone TraceLab, con il significato. Serve a capire **cosa** gestiscono; il nostro schema segue `docs/05-database.md` e le nostre convenzioni (italiano, `tenant_id`, `sede_id`, RLS).

Ogni entità ha `TenantId` (azienda), `CreatedAt`, spesso `CreatedBy` / `UpdatedAt`. Nessun concetto di **sede**: TraceLab è mono-stabilimento per azienda (da noi tutto va per tenant **e** sede).

| Entità | Campi principali |
|---|---|
| **Fornitore** | Code, Name, VatNumber, Address, City, Country, Contact, Email, Phone, **Approved** (qualificato), **Certifications**, Notes |
| **Cliente** | Code, Name, VatNumber, Address, City, Country, Contact, Email, Phone, Notes |
| **MateriaPrima** | Code, Name, Category, SupplierId (abituale), Unit, LabelText, Translations (JSON per lingua), Allergens (codici, es. `GLU,MLK`), Traces, AllergenDetail (export), Origin, IsVegan, IsVegetarian, IsOrganic, IsWater, nutrienti per 100 g (Fat, Saturates, Mufa, Pufa, Carbs, Sugars, Polyols, Erythritol, Starch, Fibre, Protein, Salt, Alcohol, OrganicAcids, Salatrims), nutrienti export (Trans, Cholesterol, AddedSugars, VitaminD, Calcium, Iron, Potassium), NutritionSource, ShelfLifeDays, Storage, **MinStock**, **Cost**, **CostUpdatedAt**, Active · derivati: Stock, OpenLots |
| **LottoMP** (arrivo) | RawMaterialId, **LotCode** (interno), SupplierId, **SupplierLot**, ReceivedAt, ExpiryDate, Quantity, **QtyRemaining**, Unit, DocNumber (DDT), **Temperature**, **PackagingOk**, **Status** (accettato/bloccato/respinto/esaurito), **UnitCost**, Notes |
| **Prodotto** | Code, Name, LegalName, Description, Category, Gtin, NetQuantity, NetUnit, EMark (℮), DrainedWeight, PortionSize, PortionLabel, ServingsPerPack, **YieldPercent**, ShelfLifeDays, **DateType** (tmc/scadenza), Storage, Usage, Origin, MayContain, ExtraStatements, PackagingInfo (ambientale), Claims, **IsSemiFinished**, Translations, **PublicToken** (e-label), Price, Active, **Version**, HouseholdMeasure(+Fr), FopCategory, FopRefAmount, **PackagingCost**, **LabourCostKg**, **OverheadPct**, **MarginPct**, **VatPct** |
| **RigaRicetta** | ProductId, RawMaterialId **o** SubProductId (semilavorato), Quantity, **ShowQuid**, SortOrder |
| **LottoProduzione** | ProductId, **LotCode**, ProducedAt, ExpiryDate, Quantity, **QtyRemaining**, Unit, **Pieces**, **Line**, **Status** (rilasciato/aperto/bloccato/richiamato/esaurito), Notes · derivati: n. spedizioni |
| **Consumo** (implicito) | lotto di produzione ↔ lotto MP o lotto di semilavorato, quantità prelevata (dall'allocazione FEFO) |
| **Spedizione** | CustomerId, **ProductionLotId**, ShippedAt, Quantity, Unit, DocNumber, Notes |
| **Richiamo** | codice, titolo, **tipo** (simulazione/ritiro/richiamo), lotto di partenza, motivo, aperto il, **tempo impiegato**, stato, lotti coinvolti |
| **Azienda** | ragione sociale, P.IVA, indirizzo, stabilimento, bollo CE, contatti, **formato lotto produzione**, **formato lotto MP**, lingue etichetta, indirizzo pubblico QR, branding |
| **Attività** (audit) | UserName, Action (crea/modifica/ricetta/export/…), Entity, At, valori prima/dopo |

**Albero di tracciabilità** (`/trace/lot/{codice}`): nodi `{kind: prod|raw|ship, lot, name, supplier, supplierLot, date, expiry, status, qty, unit, doc, children[]}` per `backward` e `forward`, più `summary` con lotti, clienti (spedizioni, quantità), fornitori e quantità spedita.
