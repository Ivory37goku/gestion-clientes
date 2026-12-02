(function () {
  'use strict';

  const CORE = window.GestionClientesCore;
  if (!CORE) throw new Error('No se pudo cargar el módulo principal de Gestión Clientes.');
  const KEY = 'gestion_clientes_data_v1';
  const CLOUD_TABLE = 'gestion_clientes';
  const CLOUD_SETUP_SQL = String.raw`-- Añade la tabla que necesita Gestión Clientes al proyecto Supabase existente.
-- No modifica ni borra la tabla ivory37_sync de Control Laboral.
-- Se puede ejecutar más de una vez sin borrar datos.

create table if not exists public.gestion_clientes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.gestion_clientes
  add column if not exists payload jsonb not null default '{}'::jsonb;
alter table public.gestion_clientes
  add column if not exists updated_at timestamptz not null default now();
alter table public.gestion_clientes enable row level security;

revoke all on table public.gestion_clientes from public, anon, authenticated;
grant select, insert, update on table public.gestion_clientes to authenticated;

drop policy if exists "Users can read their own company data" on public.gestion_clientes;
drop policy if exists "Users can create their own company data" on public.gestion_clientes;
drop policy if exists "Users can update their own company data" on public.gestion_clientes;
drop policy if exists "Users can read their own Gestión Clientes data" on public.gestion_clientes;
drop policy if exists "Users can create their own Gestión Clientes data" on public.gestion_clientes;
drop policy if exists "Users can update their own Gestión Clientes data" on public.gestion_clientes;

create policy "Users can read their own Gestión Clientes data"
  on public.gestion_clientes for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can create their own Gestión Clientes data"
  on public.gestion_clientes for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own Gestión Clientes data"
  on public.gestion_clientes for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Actualiza la caché de esquema de PostgREST inmediatamente.
notify pgrst, 'reload schema';

-- Enlaces individuales de presupuestos. Solo la función privada administra esta tabla.
create table if not exists public.gestion_clientes_quote_shares (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  quote_id text not null,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.gestion_clientes_quote_shares enable row level security;
revoke all on table public.gestion_clientes_quote_shares from public, anon, authenticated;
grant select, insert, update, delete on table public.gestion_clientes_quote_shares to service_role;
create index if not exists gestion_clientes_quote_shares_owner_quote_idx
  on public.gestion_clientes_quote_shares (owner_id, quote_id, created_at desc);
notify pgrst, 'reload schema';`;
  const COLLECTIONS = CORE.COLLECTIONS;
  const ACTIVITY_TYPES = ['Llamada', 'WhatsApp', 'Correo', 'Visita', 'Reunión', 'Nota'];
  const CANARY_ISLANDS = ['Gran Canaria', 'Tenerife', 'Lanzarote', 'Fuerteventura', 'La Palma', 'La Gomera', 'El Hierro', 'La Graciosa'];
  const GRAFCAN_CONFIG_URL = 'https://www.grafcan.es/files/wmsjson/callejero_v10.json';
  const PVGIS_CALC_URL = 'https://re.jrc.ec.europa.eu/api/v5_3/PVcalc';
  const CARTOCIUDAD_CANDIDATES_URL = 'https://www.cartociudad.es/geocoder/api/geocoder/candidates';
  const CARTOCIUDAD_FIND_URL = 'https://www.cartociudad.es/geocoder/api/geocoder/find';
  const CANARIAS_GEOCODER_URL = 'https://datos.canarias.es/api/estadisticas/georref/api/v1/search';
  const BRAND_PALETTES = [
    { id: 'solar', name: 'Solar premium', primary: '#A6D94A', secondary: '#557C35' },
    { id: 'emerald', name: 'Esmeralda', primary: '#34D399', secondary: '#047857' },
    { id: 'ocean', name: 'Océano', primary: '#38BDF8', secondary: '#0369A1' },
    { id: 'amber', name: 'Ámbar', primary: '#FBBF24', secondary: '#B45309' },
    { id: 'violet', name: 'Violeta', primary: '#A78BFA', secondary: '#6D28D9' },
    { id: 'coral', name: 'Coral', primary: '#FB7185', secondary: '#BE123C' }
  ];
  const BRAND_ICON_SYMBOLS = [
    { id: 'panel', name: 'Panel solar' }, { id: 'sun', name: 'Sol' },
    { id: 'bolt', name: 'Energía' }, { id: 'monogram', name: 'Solo iniciales' }
  ];
  const BRAND_ICON_SHAPES = [{ id: 'rounded', name: 'Redondeado' }, { id: 'circle', name: 'Circular' }, { id: 'square', name: 'Cuadrado' }];
  const CLIENT_PORTAL_BASE_URL = 'https://ivory37goku.github.io/gestion-clientes/cliente.html';
  const SOLAR_PRICE_SOURCES = {
    canary: { label: 'Green Group Canarias · junio 2026', url: 'https://greengroupcanarias.com/precio-placas-solares-canarias-2026/' },
    market: { label: 'GreenExperts · desglose residencial fotovoltaico 2026', url: 'https://greenexperts.es/guia-precios/placas-solares/precio-instalacion-fotovoltaica-5-kw/' },
    prices: { label: 'GreenExperts · desglose fotovoltaico 2026', url: 'https://greenexperts.es/guia-precios/placas-solares/instalar-placas-solares/' },
    cype: { label: 'CYPE · coste directo de mano de obra', url: 'https://www.generadordeprecios.info/obra_nueva/Instalaciones/Electricas/Puesta_a_tierra/Red_de_equipotencialidad.html' },
    ciec: { label: 'CIEC · Instalaciones Canarias 2026', url: 'https://www.fundacionciec.es/index.php?Itemid=86&id=1&layout=blog&option=com_content&view=section' },
    coelca: { label: 'Coelca · tarifa de compra de la empresa', url: 'https://coelca.es/175-energia-solar' },
    preoc: { label: 'PREOC 2026 · módulo fotovoltaico 450 Wp instalado', url: 'https://www.preoc.es/base_de_precios/D45AG160/PANEL%20ERA%20450W%2024V%20MONOCRISTALINO%20PERC' },
    travel: { label: 'Tarifa publicada en Tenerife · consulta noviembre 2026', url: 'https://okservice.es/servicios/energias-renovables-tenerife' },
    obramat: { label: 'OBRAMAT · precio público de material', url: 'https://www.obramat.es/fotovoltaica/paneles-solares/' },
    retailBoards: { label: 'El Almacén Fotovoltaico · cuadros y protecciones', url: 'https://elalmacenfotovoltaico.com/37-cuadros-y-protecciones' },
    retailAccessories: { label: 'El Almacén Fotovoltaico · accesorios solares', url: 'https://elalmacenfotovoltaico.com/27-accesorios-y-componentes' },
    retailCables: { label: 'El Almacén Fotovoltaico · cableado y conexiones', url: 'https://elalmacenfotovoltaico.com/36-cableado-solar-y-conexiones' },
    retailStructures: { label: 'El Almacén Fotovoltaico · estructura Sunfer', url: 'https://elalmacenfotovoltaico.com/estructura-cubierta-de-teja/11-kit-4-soporte-coplanar-atornillado-para-cubierta-de-teja-sunfer-01v4.html' }
  };
  const RETAIL_PVP_NET_NOTE = 'Referencia de PVP minorista publicada con IVA peninsular incluido; el precio de esta partida se guarda como base neta orientativa y la app añade el IGIC configurado. No es el coste negociado de Coelca: importa tu tarifa para calcular el margen. Confirma modelo, stock y transporte a Canarias.';
  const OBRAMAT_REFERENCE_NOTE = 'Importe publicado sin IGIC · consultado el 25/11/2026. Confirma el precio final y stock seleccionando el almacén de Tenerife. Montaje y transporte aparte.';
  const SOLAR_QUOTE_CATALOG = [
    { id: 'retail-obramat-sunfer03v1', group: 'estructuras', category: 'Material', description: 'Soporte coplanar Sunfer 03V1 para 1 módulo · OBRAMAT', unit: 'ud', unitCost: 27.10, costOnly: true, defaultQuantity: 1, range: '29,00 € con IGIC · PVP publicado', source: 'obramat', sourceUrl: 'https://www.obramat.es/fotovoltaica/soportes-placa-solar/', sourceNote: OBRAMAT_REFERENCE_NOTE },
    { id: 'retail-obramat-sunfer03v3', group: 'estructuras', category: 'Material', description: 'Soporte coplanar Sunfer 03V3 para 3 módulos · OBRAMAT', unit: 'kit', unitCost: 84.11, costOnly: true, defaultQuantity: 1, range: '90,00 € con IGIC · PVP publicado', source: 'obramat', sourceUrl: 'https://www.obramat.es/fotovoltaica/soportes-placa-solar/', sourceNote: OBRAMAT_REFERENCE_NOTE },
    { id: 'retail-obramat-sunfer03v5', group: 'estructuras', category: 'Material', description: 'Soporte coplanar Sunfer 03V5 para 5 módulos · OBRAMAT', unit: 'kit', unitCost: 137.38, costOnly: true, defaultQuantity: 1, range: '147,00 € con IGIC · PVP publicado', source: 'obramat', sourceUrl: 'https://www.obramat.es/fotovoltaica/soportes-placa-solar/', sourceNote: OBRAMAT_REFERENCE_NOTE },
    { id: 'retail-obramat-sunfer01v3', group: 'estructuras', category: 'Material', description: 'Soporte coplanar Sunfer 01V3 CLIP para 3 módulos · OBRAMAT', unit: 'kit', unitCost: 101.87, costOnly: true, defaultQuantity: 1, range: '109,00 € con IGIC · PVP publicado', source: 'obramat', sourceUrl: 'https://www.obramat.es/fotovoltaica/soportes-placa-solar/', sourceNote: OBRAMAT_REFERENCE_NOTE },
    { id: 'retail-obramat-sunfer01v4', group: 'estructuras', category: 'Material', description: 'Soporte coplanar Sunfer 01V4 CLIP para 4 módulos · OBRAMAT', unit: 'kit', unitCost: 129.91, costOnly: true, defaultQuantity: 1, range: '139,00 € con IGIC · PVP publicado', source: 'obramat', sourceUrl: 'https://www.obramat.es/fotovoltaica/soportes-placa-solar/', sourceNote: OBRAMAT_REFERENCE_NOTE },
    { id: 'retail-obramat-sunfer01v5', group: 'estructuras', category: 'Material', description: 'Soporte coplanar Sunfer 01V5 CLIP para 5 módulos · OBRAMAT', unit: 'kit', unitCost: 154.21, costOnly: true, defaultQuantity: 1, range: '165,00 € con IGIC · PVP publicado', source: 'obramat', sourceUrl: 'https://www.obramat.es/fotovoltaica/soportes-placa-solar/', sourceNote: OBRAMAT_REFERENCE_NOTE },
    { id: 'retail-obramat-sunferg13600', group: 'estructuras', category: 'Material', description: 'Perfil Sunfer G1 de 3,6 m · OBRAMAT', unit: 'ud', unitCost: 28.04, costOnly: true, defaultQuantity: 1, range: '30,00 € con IGIC · PVP publicado', source: 'obramat', sourceUrl: 'https://www.obramat.es/fotovoltaica/soportes-placa-solar/', sourceNote: OBRAMAT_REFERENCE_NOTE },
    { id: 'retail-obramat-huawei8', group: 'inversores', category: 'Material', description: 'Inversor híbrido monofásico Huawei SUN2000-8K-LC0 · 8 kW · OBRAMAT', unit: 'ud', unitCost: 1214.02, costOnly: true, defaultQuantity: 1, range: '1.299,00 € con IGIC · PVP publicado', source: 'obramat', sourceUrl: 'https://www.obramat.es/fotovoltaica/inversores-solares/inversores-de-red/', sourceNote: OBRAMAT_REFERENCE_NOTE },
    { id: 'retail-obramat-huawei10', group: 'inversores', category: 'Material', description: 'Inversor híbrido monofásico Huawei SUN2000-10K-LC0 · 10 kW · OBRAMAT', unit: 'ud', unitCost: 1307.48, costOnly: true, defaultQuantity: 1, range: '1.399,00 € con IGIC · PVP publicado', source: 'obramat', sourceUrl: 'https://www.obramat.es/fotovoltaica/inversores-solares/inversores-de-red/', sourceNote: OBRAMAT_REFERENCE_NOTE },
    { id: 'retail-obramat-victron5000', group: 'inversores', category: 'Material', description: 'Inversor cargador Victron MultiPlus-II 48/5000/70-50 · OBRAMAT', unit: 'ud', unitCost: 625.23, costOnly: true, defaultQuantity: 1, range: '669,00 € con IGIC · PVP publicado', source: 'obramat', sourceUrl: 'https://www.obramat.es/productos/bateria-litio-3-5kwh-48v-pylontech-us3000c-10928204.html', sourceNote: OBRAMAT_REFERENCE_NOTE },
    { id: 'retail-obramat-pylontech3500', group: 'baterias', category: 'Material', description: 'Batería LFP Pylontech US3000C de 3,5 kWh y 48 V · OBRAMAT', unit: 'ud', unitCost: 686.92, costOnly: true, defaultQuantity: 1, range: '735,00 € con IGIC · PVP publicado', source: 'obramat', sourceUrl: 'https://www.obramat.es/fotovoltaica/bateria-placa-solar/', sourceNote: OBRAMAT_REFERENCE_NOTE },
    { id: 'retail-obramat-eleksolgel250', group: 'baterias', category: 'Material', description: 'Batería gel Eleksol de 12 V y 250 Ah C100 · OBRAMAT', unit: 'ud', unitCost: 247.66, costOnly: true, defaultQuantity: 1, range: '265,00 € con IGIC · PVP publicado', source: 'obramat', sourceUrl: 'https://www.obramat.es/fotovoltaica/bateria-placa-solar/baterias-solares/', sourceNote: OBRAMAT_REFERENCE_NOTE },
    { id: 'retail-obramat-eleksolgel300', group: 'baterias', category: 'Material', description: 'Batería gel Eleksol de 12 V y 300 Ah C100 · OBRAMAT', unit: 'ud', unitCost: 297.20, costOnly: true, defaultQuantity: 1, range: '318,00 € con IGIC · PVP publicado', source: 'obramat', sourceUrl: 'https://www.obramat.es/fotovoltaica/bateria-placa-solar/baterias-solares/', sourceNote: OBRAMAT_REFERENCE_NOTE },
    { id: 'retail-obramat-solarred10', group: 'electricos', category: 'Material', description: 'Cable solar H1Z2Z2-K 10 mm² rojo · rollo de 100 m · OBRAMAT', unit: 'rollo', unitCost: 116.82, costOnly: true, defaultQuantity: 1, range: '125,00 € con IGIC · PVP publicado', source: 'obramat', sourceUrl: 'https://www.obramat.es/fotovoltaica/cable-solar/?p=1', sourceNote: OBRAMAT_REFERENCE_NOTE },
    { id: 'retail-obramat-solarblack10', group: 'electricos', category: 'Material', description: 'Cable solar H1Z2Z2-K 10 mm² negro · rollo de 100 m · OBRAMAT', unit: 'rollo', unitCost: 140.19, costOnly: true, defaultQuantity: 1, range: '150,00 € con IGIC · PVP publicado', source: 'obramat', sourceUrl: 'https://www.obramat.es/fotovoltaica/cable-solar/?p=1', sourceNote: OBRAMAT_REFERENCE_NOTE },
    { id: 'retail-obramat-huaweidongle', group: 'equipos', category: 'Material', description: 'Módulo de comunicaciones Huawei Smart Dongle WLAN-FE · OBRAMAT', unit: 'ud', unitCost: 54.21, costOnly: true, defaultQuantity: 1, range: '58,00 € con IGIC · PVP publicado', source: 'obramat', sourceUrl: 'https://www.obramat.es/fotovoltaica/paneles-solares/kit-solar-p.html', sourceNote: OBRAMAT_REFERENCE_NOTE },
    { id: 'retail-obramat-solarbloc-clamp', group: 'estructuras', category: 'Material', description: 'Presor central Solarbloc 30–35 mm · pack de 2 · OBRAMAT', unit: 'pack', unitCost: 5.37, costOnly: true, defaultQuantity: 1, range: '5,75 € con IGIC · PVP publicado', source: 'obramat', sourceUrl: 'https://www.obramat.es/fotovoltaica/paneles-solares/solar-p.html', sourceNote: OBRAMAT_REFERENCE_NOTE },
    { id: 'retail-obramat-eleksol200', group: 'modulos', category: 'Material', description: 'Panel Eleksol 200 W · OBRAMAT', unit: 'ud', unitCost: 58.88, costOnly: true, defaultQuantity: 1, range: '63,00 € con IGIC · PVP publicado', source: 'obramat', sourceUrl: 'https://www.obramat.es/fotovoltaica/paneles-solares/placas-fotovoltaicas-p.html', sourceNote: OBRAMAT_REFERENCE_NOTE },
    { id: 'retail-obramat-solera25', group: 'electricos', category: 'Material', description: 'Magnetotérmico Solera 1P+N 25 A · OBRAMAT', unit: 'ud', unitCost: 6.82, costOnly: true, defaultQuantity: 1, range: '7,30 € con IGIC · PVP publicado', source: 'obramat', sourceUrl: 'https://www.obramat.es/electricidad/registro-electrico/cajas-de-mecanismos/mecanismo-electricidad-p.html', sourceNote: OBRAMAT_REFERENCE_NOTE },
    { id: 'retail-obramat-resi932', group: 'electricos', category: 'Material', description: 'Magnetotérmico Schneider Resi9 2P 32 A · OBRAMAT', unit: 'ud', unitCost: 7.71, costOnly: true, defaultQuantity: 1, range: '8,25 € con IGIC · PVP publicado', source: 'obramat', sourceUrl: 'https://www.obramat.es/electricidad/proteccion/interruptores-magnetotermicos/?p=1', sourceNote: OBRAMAT_REFERENCE_NOTE },
    { id: 'kit-3kwp', group: 'kits', category: 'Otros', description: 'Instalación fotovoltaica residencial 3 kWp sin batería · llave en mano', unit: 'servicio', unitPrice: 5000, defaultQuantity: 1, range: '4.500–5.500 €', source: 'canary', sourceNote: 'Incluye sistema y montaje según la referencia publicada. No lo combines con las mismas partidas desglosadas.' },
    { id: 'kit-5kwp', group: 'kits', category: 'Otros', description: 'Instalación fotovoltaica residencial 5 kWp sin batería · llave en mano', unit: 'servicio', unitPrice: 7000, defaultQuantity: 1, range: '6.000–8.000 €', source: 'canary', sourceNote: 'Incluye sistema y montaje según la referencia publicada. No lo combines con las mismas partidas desglosadas.' },
    { id: 'kit-5kwp-battery', group: 'kits', category: 'Otros', description: 'Instalación fotovoltaica 5 kWp con batería 5 kWh · llave en mano', unit: 'servicio', unitPrice: 10250, defaultQuantity: 1, range: '9.000–11.500 €', source: 'canary', sourceNote: 'Paquete completo con batería. No lo combines con las mismas partidas desglosadas.' },
    { id: 'panel-tier1', group: 'modulos', category: 'Material', description: 'Panel fotovoltaico monocristalino TOPCon 425–460 Wp · gama Tier 1', unit: 'ud', unitPrice: 130, defaultQuantity: 12, panelWp: 450, quantityRule: 'panels', featured: true, range: '110–155 €/panel', source: 'market', sourceNote: 'Precio orientativo de suministro; verifica marca, potencia, stock y transporte.' },
    { id: 'inverter-string', group: 'inversores', category: 'Material', description: 'Inversor fotovoltaico string monofásico 5 kW', unit: 'ud', unitPrice: 850, defaultQuantity: 1, featured: true, range: '700–1.350 €/equipo', source: 'market', sourceNote: 'Precio de equipo, sin añadir montaje ni legalización.' },
    { id: 'inverter-hybrid', group: 'inversores', category: 'Material', description: 'Inversor híbrido monofásico 5 kW preparado para batería', unit: 'ud', unitPrice: 1250, defaultQuantity: 1, featured: true, range: '1.000–1.850 €/equipo', source: 'market', sourceNote: 'Precio de equipo; el rango depende de marca y gama.' },
    { id: 'battery-5kwh', group: 'baterias', category: 'Material', description: 'Ampliación con batería LFP de 5 kWh instalada', unit: 'ud', unitPrice: 4250, defaultQuantity: 1, featured: true, range: '3.500–5.000 €/sistema', source: 'market', sourceNote: 'Incremento orientativo para añadir almacenamiento; comprueba compatibilidad con el inversor.' },
    { id: 'structure-tile', group: 'estructuras', category: 'Material', description: 'Estructura certificada para cubierta inclinada de teja · juego por módulo', unit: 'ud', unitPrice: 50, defaultQuantity: 12, panelWp: 450, quantityRule: 'panels', featured: true, range: '500–750 € para 12 paneles', source: 'market', sourceNote: 'Referencia de estructura, sin paneles. Comprueba rastreles, teja, anclajes y estanqueidad.' },
    { id: 'structure-flat', group: 'estructuras', category: 'Material', description: 'Estructura lastrada para cubierta plana · juego por módulo', unit: 'ud', unitPrice: 67, defaultQuantity: 12, panelWp: 450, quantityRule: 'panels', range: '700–900 € para 12 paneles', source: 'market', sourceNote: 'Referencia para estructura lastrada; valida cargas, viento, inclinación y membrana.' },
    { id: 'wiring-protection', group: 'electricos', category: 'Material', description: 'Cableado FV, conectores y protecciones DC/AC para sistema monofásico', unit: 'kWp', unitPrice: 80, defaultQuantity: 5, quantityRule: 'kwp', featured: true, range: '300–500 € para 5 kWp (60–100 €/kWp)', source: 'market', sourceNote: 'Precio prorrateado por potencia; dimensiona secciones, distancias y protecciones según proyecto y REBT.' },
    { id: 'mounting-labor', group: 'montaje', category: 'Mano de obra', description: 'Montaje, conexionado y puesta en marcha residencial · precio de referencia por kWp', unit: 'kWp', unitPrice: 300, defaultQuantity: 5, quantityRule: 'kwp', featured: true, range: '250–450 €/kWp', source: 'prices', sourceNote: 'Partida de mano de obra; evita duplicarla con horas del equipo o con un pack llave en mano.' },
    { id: 'electrician-hour', group: 'montaje', category: 'Mano de obra', description: 'Oficial de 1.ª electricista · hora de trabajo', unit: 'horas', unitPrice: 52.5, unitCost: 25.52, defaultQuantity: 8, range: '52,50 €/h venta · 25,52 €/h coste CYPE', source: 'cype', sourceNote: 'Tarifa sugerida a partir de tu presupuesto reciente. Coste directo CYPE de referencia: 25,52 €/h. Ajusta ambos importes a la tarifa y coste reales de tu empresa.' },
    { id: 'helper-hour', group: 'montaje', category: 'Mano de obra', description: 'Ayudante electricista · hora de trabajo', unit: 'horas', unitPrice: 23.54, defaultQuantity: 8, range: '23,54 €/hora de coste directo', source: 'cype', costOnly: true, sourceNote: 'CYPE publica este importe como coste directo interno, no como tarifa de venta. Indica el precio que cobrarás al cliente.' },
    { id: 'legalization', group: 'gestion', category: 'Otros', description: 'Memoria técnica, CIE y tramitación de autoconsumo residencial <10 kW', unit: 'servicio', unitPrice: 400, defaultQuantity: 1, featured: true, range: '300–500 €/servicio orientativo', source: 'market', sourceNote: 'Comprueba el alcance, tasas y requisitos concretos de la instalación en Canarias.' },
    { id: 'scaffold', group: 'montaje', category: 'Otros', description: 'Medios auxiliares por altura o acceso difícil (andamio/plataforma)', unit: 'servicio', unitPrice: 350, defaultQuantity: 1, range: '200–500 € adicionales', source: 'market', sourceNote: 'Añadir solo cuando la altura y el acceso lo requieran.' },
    { id: 'travel-visit', group: 'gestion', category: 'Desplazamiento', description: 'Desplazamiento técnico dentro de la isla · visita/trayecto', unit: 'trayecto', unitPrice: 50, defaultQuantity: 1, featured: true, range: '≈26,71–80,55 € con IGIC en la tarifa consultada', source: 'travel', sourceNote: 'Referencia de un servicio publicado en Tenerife; valor de partida aproximado sin IGIC. Ajusta por isla, distancia y viajes interinsulares.' },
    { id: 'kit-8kwp', group: 'kits', category: 'Otros', description: 'Instalación fotovoltaica residencial 8 kWp sin batería · llave en mano', unit: 'servicio', unitPrice: 10000, defaultQuantity: 1, range: '8.500–11.500 €', source: 'market', sourceNote: 'Paquete residencial orientativo. No lo combines con las partidas desglosadas del mismo alcance.' },
    { id: 'kit-10kwp', group: 'kits', category: 'Otros', description: 'Instalación fotovoltaica residencial 10 kWp sin batería · llave en mano', unit: 'servicio', unitPrice: 14000, defaultQuantity: 1, range: '12.000–16.000 €', source: 'market', sourceNote: 'Referencia nacional orientativa; confirma trifásica, cubierta, protecciones, legalización y transporte a Canarias.' },
    { id: 'kit-5kwp-battery-10', group: 'kits', category: 'Otros', description: 'Instalación fotovoltaica 5 kWp con batería LFP 10 kWh · llave en mano', unit: 'servicio', unitPrice: 13000, defaultQuantity: 1, range: '11.000–15.000 €', source: 'market', sourceNote: 'Paquete completo orientativo. No lo combines con las partidas desglosadas del mismo alcance.' },
    { id: 'kit-8kwp-battery-10', group: 'kits', category: 'Otros', description: 'Instalación fotovoltaica 8 kWp con batería LFP 10 kWh · llave en mano', unit: 'servicio', unitPrice: 16500, defaultQuantity: 1, range: '14.000–19.000 €', source: 'market', sourceNote: 'Paquete completo orientativo. Comprueba potencia de inversor, fases, espacio y compatibilidad.' },
    { id: 'panel-bifacial', group: 'modulos', category: 'Material', description: 'Panel fotovoltaico TOPCon bifacial 440–460 Wp · gama premium', unit: 'ud', unitPrice: 155, defaultQuantity: 12, panelWp: 450, quantityRule: 'panels', range: '130–190 €/panel', source: 'market', sourceNote: 'Suministro sin estructura ni montaje. La ganancia bifacial depende de la superficie reflectante y el montaje.' },
    { id: 'panel-fullblack', group: 'modulos', category: 'Material', description: 'Panel fotovoltaico monocristalino full black 425–460 Wp', unit: 'ud', unitPrice: 150, defaultQuantity: 12, panelWp: 450, quantityRule: 'panels', range: '125–180 €/panel', source: 'market', sourceNote: 'Suministro orientativo; confirma modelo, potencia, garantía y disponibilidad.' },
    { id: 'panel-installed-preoc', group: 'modulos', category: 'Material', description: 'Suministro y colocación de módulo fotovoltaico monocristalino 450 Wp', unit: 'ud', unitPrice: 190, defaultQuantity: 12, panelWp: 450, quantityRule: 'panels', range: '≈190 €/ud en la partida PREOC consultada', source: 'preoc', sourceNote: 'La partida de referencia incluye colocación y mano de obra básica por panel; no la sumes con el montaje de esos mismos paneles.' },
    { id: 'inverter-string-3', group: 'inversores', category: 'Material', description: 'Inversor string monofásico 3 kW · sin batería', unit: 'ud', unitPrice: 650, defaultQuantity: 1, range: '550–850 €/equipo', source: 'market', sourceNote: 'Suministro del equipo; comprueba MPPT, tensión de strings, garantía y monitorización.' },
    { id: 'inverter-string-8', group: 'inversores', category: 'Material', description: 'Inversor string trifásico 8 kW · sin batería', unit: 'ud', unitPrice: 1400, defaultQuantity: 1, range: '1.100–1.900 €/equipo', source: 'market', sourceNote: 'Suministro del equipo; selecciona la fase según acometida y diseño eléctrico.' },
    { id: 'inverter-string-10', group: 'inversores', category: 'Material', description: 'Inversor string trifásico 10 kW · sin batería', unit: 'ud', unitPrice: 1750, defaultQuantity: 1, range: '1.400–2.400 €/equipo', source: 'market', sourceNote: 'Suministro del equipo; selecciona la fase según acometida y diseño eléctrico.' },
    { id: 'inverter-string-15', group: 'inversores', category: 'Material', description: 'Inversor string trifásico 15 kW · sin batería', unit: 'ud', unitPrice: 2300, defaultQuantity: 1, range: '1.900–3.000 €/equipo', source: 'market', sourceNote: 'Suministro del equipo; verifica cálculo de strings, tensión máxima y requisitos de conexión.' },
    { id: 'inverter-string-20', group: 'inversores', category: 'Material', description: 'Inversor string trifásico 20 kW · sin batería', unit: 'ud', unitPrice: 2850, defaultQuantity: 1, range: '2.400–3.800 €/equipo', source: 'market', sourceNote: 'Suministro del equipo; verifica cálculo de strings, tensión máxima y requisitos de conexión.' },
    { id: 'inverter-hybrid-3', group: 'inversores', category: 'Material', description: 'Inversor híbrido monofásico 3 kW preparado para batería', unit: 'ud', unitPrice: 1000, defaultQuantity: 1, range: '850–1.350 €/equipo', source: 'market', sourceNote: 'Suministro del equipo; confirma batería compatible y protocolo de comunicaciones.' },
    { id: 'inverter-hybrid-8', group: 'inversores', category: 'Material', description: 'Inversor híbrido trifásico 8 kW preparado para batería', unit: 'ud', unitPrice: 1900, defaultQuantity: 1, range: '1.600–2.600 €/equipo', source: 'market', sourceNote: 'Suministro del equipo; confirma batería compatible, fases y potencia de respaldo.' },
    { id: 'inverter-hybrid-10', group: 'inversores', category: 'Material', description: 'Inversor híbrido trifásico 10 kW preparado para batería', unit: 'ud', unitPrice: 2300, defaultQuantity: 1, range: '1.900–3.200 €/equipo', source: 'market', sourceNote: 'Suministro del equipo; confirma batería compatible, fases y potencia de respaldo.' },
    { id: 'inverter-hybrid-15', group: 'inversores', category: 'Material', description: 'Inversor híbrido trifásico 15 kW preparado para batería', unit: 'ud', unitPrice: 3300, defaultQuantity: 1, range: '2.800–4.500 €/equipo', source: 'market', sourceNote: 'Suministro del equipo; valida compatibilidad de almacenamiento y dimensionado trifásico.' },
    { id: 'inverter-hybrid-20', group: 'inversores', category: 'Material', description: 'Inversor híbrido trifásico 20 kW preparado para batería', unit: 'ud', unitPrice: 4200, defaultQuantity: 1, range: '3.600–5.800 €/equipo', source: 'market', sourceNote: 'Suministro del equipo; valida compatibilidad de almacenamiento y dimensionado trifásico.' },
    { id: 'microinverter', group: 'inversores', category: 'Material', description: 'Microinversor de 1–2 módulos con monitorización', unit: 'ud', unitPrice: 175, defaultQuantity: 12, panelWp: 450, quantityRule: 'panels', range: '140–230 €/unidad', source: 'market', sourceNote: 'Unidades necesarias según diseño y módulos admitidos; no combinar sin revisar el esquema eléctrico.' },
    { id: 'power-optimizer', group: 'inversores', category: 'Material', description: 'Optimizador de potencia por módulo para tejado con sombras', unit: 'ud', unitPrice: 70, defaultQuantity: 1, panelWp: 450, quantityRule: 'panels', range: '55–100 €/módulo', source: 'market', sourceNote: 'Instalar solo si el diseño y el fabricante del inversor lo requieren.' },
    { id: 'battery-supply-5kwh', group: 'baterias', category: 'Material', description: 'Batería LFP modular 5 kWh · suministro sin instalación', unit: 'ud', unitPrice: 2300, defaultQuantity: 1, range: '1.800–3.000 €/módulo', source: 'market', sourceNote: 'Suministro orientativo; confirma capacidad útil, BMS, inversor compatible y garantía.' },
    { id: 'battery-supply-10kwh', group: 'baterias', category: 'Material', description: 'Sistema de baterías LFP 10 kWh · suministro sin instalación', unit: 'ud', unitPrice: 4300, defaultQuantity: 1, range: '3.500–5.500 €/sistema', source: 'market', sourceNote: 'Suministro orientativo; confirma capacidad útil, BMS, inversor compatible y garantía.' },
    { id: 'battery-rack', group: 'baterias', category: 'Material', description: 'Armario, base o bastidor para batería modular', unit: 'ud', unitPrice: 320, defaultQuantity: 1, range: '200–500 €/unidad', source: 'market', sourceNote: 'Añadir únicamente si el fabricante no incluye la base o el armario.' },
    { id: 'battery-retrofit-labor', group: 'baterias', category: 'Mano de obra', description: 'Montaje, cableado, parametrización y pruebas de batería', unit: 'servicio', unitPrice: 450, defaultQuantity: 1, range: '300–700 €/servicio', source: 'prices', sourceNote: 'No incluye el suministro de batería ni cambios de inversor.' },
    { id: 'structure-sheet', group: 'estructuras', category: 'Material', description: 'Anclajes y estructura para panel sobre chapa sándwich / cubierta metálica', unit: 'ud', unitPrice: 45, defaultQuantity: 12, panelWp: 450, quantityRule: 'panels', range: '400–650 € para 12 paneles', source: 'market', sourceNote: 'Por módulo; comprueba espesor, greca, puntos de anclaje y estanqueidad.' },
    { id: 'structure-slate', group: 'estructuras', category: 'Material', description: 'Anclajes y estructura para cubierta de pizarra o teja especial', unit: 'ud', unitPrice: 65, defaultQuantity: 12, panelWp: 450, quantityRule: 'panels', range: '550–900 € para 12 paneles', source: 'market', sourceNote: 'Por módulo; el anclaje depende del soporte y puede requerir reposición o sellado.' },
    { id: 'structure-carport', group: 'estructuras', category: 'Material', description: 'Estructura tipo pérgola / marquesina fotovoltaica · referencia por módulo', unit: 'ud', unitPrice: 110, defaultQuantity: 12, panelWp: 450, quantityRule: 'panels', range: '90–180 €/módulo, sin obra civil', source: 'market', sourceNote: 'No incluye cimentación, canalización ni cálculo estructural de la marquesina.' },
    { id: 'roof-repair', group: 'estructuras', category: 'Otros', description: 'Reparación menor de tejas, sellado de anclajes y pasos de cable', unit: 'servicio', unitPrice: 180, defaultQuantity: 1, range: '100–350 €/intervención', source: 'prices', sourceNote: 'Estimación de partida; valorar sobre cubierta después de la visita técnica.' },
    { id: 'dc-cable-4mm', group: 'electricos', category: 'Material', description: 'Cable solar DC H1Z2Z2-K 4 mm², resistente UV', unit: 'm', unitPrice: 2.6, defaultQuantity: 40, range: '2–4 €/m orientativo', source: 'market', sourceNote: 'Longitud estimada: mide el recorrido real y verifica caída de tensión y normativa.' },
    { id: 'dc-cable-6mm', group: 'electricos', category: 'Material', description: 'Cable solar DC H1Z2Z2-K 6 mm², resistente UV', unit: 'm', unitPrice: 3.2, defaultQuantity: 50, range: '2,50–5 €/m orientativo', source: 'market', sourceNote: 'Longitud estimada: mide el recorrido real y verifica caída de tensión y normativa.' },
    { id: 'ac-cable-6mm', group: 'electricos', category: 'Material', description: 'Cableado AC 6 mm² para conexión de inversor monofásico', unit: 'm', unitPrice: 4, defaultQuantity: 15, range: '3–6 €/m orientativo', source: 'market', sourceNote: 'La sección y longitud deben calcularse según intensidad, distancia y REBT.' },
    { id: 'ac-cable-10mm', group: 'electricos', category: 'Material', description: 'Cableado AC 10 mm² para conexión de inversor', unit: 'm', unitPrice: 6, defaultQuantity: 15, range: '4–8 €/m orientativo', source: 'market', sourceNote: 'La sección y longitud deben calcularse según intensidad, distancia y REBT.' },
    { id: 'conduit-25mm', group: 'electricos', category: 'Material', description: 'Tubo / canalización de protección para cableado solar', unit: 'm', unitPrice: 2.8, defaultQuantity: 20, range: '2–5 €/m orientativo', source: 'market', sourceNote: 'La cantidad depende del recorrido, exterior/interior, diámetro y resistencia UV.' },
    { id: 'mc4-pair', group: 'electricos', category: 'Material', description: 'Juego de conectores fotovoltaicos compatibles tipo MC4', unit: 'par', unitPrice: 8, defaultQuantity: 2, range: '6–14 €/par orientativo', source: 'market', sourceNote: 'Verifica compatibilidad del conector con el cable y el fabricante del módulo.' },
    { id: 'dc-protection', group: 'electricos', category: 'Material', description: 'Cuadro de protección DC: seccionador, fusibles y sobretensiones tipo II', unit: 'ud', unitPrice: 190, defaultQuantity: 1, range: '130–300 €/cuadro', source: 'market', sourceNote: 'Dimensionar número de strings, corriente y coordinación de protecciones.' },
    { id: 'ac-protection-1ph', group: 'electricos', category: 'Material', description: 'Cuadro de protección AC monofásico para inversor fotovoltaico', unit: 'ud', unitPrice: 200, defaultQuantity: 1, range: '140–320 €/cuadro', source: 'market', sourceNote: 'Incluye protecciones de referencia; definir diferencial, magnetotérmico y sobretensiones según proyecto.' },
    { id: 'protection-kit-1ph', group: 'electricos', category: 'Material', description: 'Conjunto de protecciones DC + AC para instalación monofásica', unit: 'ud', unitPrice: 370, defaultQuantity: 1, featured: true, range: '280–600 €/conjunto', source: 'market', sourceNote: 'Partida combinada para el generador de presupuesto; no añadir también los cuadros DC y AC por separado.' },
    { id: 'protection-kit-3ph', group: 'electricos', category: 'Material', description: 'Conjunto de protecciones DC + AC para instalación trifásica', unit: 'ud', unitPrice: 520, defaultQuantity: 1, range: '400–850 €/conjunto', source: 'market', sourceNote: 'Partida combinada; dimensionar por corriente, número de strings y normativa. No añadir los cuadros por separado.' },
    { id: 'combiner-box', group: 'electricos', category: 'Material', description: 'Caja combinadora DC para dos o más strings', unit: 'ud', unitPrice: 260, defaultQuantity: 1, range: '180–450 €/unidad', source: 'market', sourceNote: 'Añadir cuando el diseño requiera combinar strings; no es necesaria en todas las instalaciones.' },
    { id: 'grounding-kit', group: 'electricos', category: 'Material', description: 'Puesta a tierra, conductor y unión equipotencial de estructura FV', unit: 'servicio', unitPrice: 110, defaultQuantity: 1, range: '70–180 €/instalación', source: 'market', sourceNote: 'Comprobar continuidad, sección y conexión según diseño y REBT.' },
    { id: 'cable-set-kwp', group: 'electricos', category: 'Material', description: 'Lote proporcional de cable FV, conectores, canalización y pequeño material', unit: 'kWp', unitPrice: 60, defaultQuantity: 5, quantityRule: 'kwp', featured: true, range: '45–95 €/kWp orientativo', source: 'market', sourceNote: 'Cantidad y sección estimadas por potencia; revisar recorrido real. No incluye protecciones.' },
    { id: 'smart-meter', group: 'electricos', category: 'Material', description: 'Medidor inteligente / vatímetro para control de excedentes', unit: 'ud', unitPrice: 160, defaultQuantity: 1, range: '100–280 €/equipo', source: 'market', sourceNote: 'Comprueba compatibilidad y protocolo de comunicación con el inversor seleccionado.' },
    { id: 'wifi-dongle', group: 'electricos', category: 'Material', description: 'Módulo Wi-Fi / datalogger para monitorización del inversor', unit: 'ud', unitPrice: 70, defaultQuantity: 1, range: '40–140 €/unidad', source: 'market', sourceNote: 'Puede venir incluido con el inversor; confirmar antes de presupuestarlo.' },
    { id: 'eps-backup-board', group: 'electricos', category: 'Material', description: 'Cuadro de respaldo EPS para circuitos prioritarios', unit: 'ud', unitPrice: 480, defaultQuantity: 1, range: '350–850 €/cuadro', source: 'market', sourceNote: 'Solo para inversores con salida de respaldo compatible; no equivale a respaldar toda la vivienda.' },
    { id: 'ac-board-mono-16', group: 'electricos', category: 'Material', description: 'Cuadro AC fotovoltaico premontado monofásico 16 A · diferencial superinmunizado y sobretensiones', unit: 'ud', unitPrice: 158.68, defaultQuantity: 1, range: 'PVP publicado 192,00 € IVA incl. · base orientativa 158,68 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Diferencial 40 A, magnetotérmico 16 A, protector de sobretensiones AC tipo 2, envolvente estanca y cableado. No añadir además otro cuadro AC.' },
    { id: 'ac-board-mono-20', group: 'electricos', category: 'Material', description: 'Cuadro AC fotovoltaico premontado monofásico 20 A · diferencial superinmunizado y sobretensiones', unit: 'ud', unitPrice: 164.50, defaultQuantity: 1, range: 'PVP publicado 199,05 € IVA incl. · base orientativa 164,50 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Diferencial 40 A, magnetotérmico 20 A, protector de sobretensiones AC tipo 2, envolvente estanca y cableado. No añadir además otro cuadro AC.' },
    { id: 'ac-board-mono-25', group: 'electricos', category: 'Material', description: 'Cuadro AC fotovoltaico premontado monofásico 25 A · diferencial superinmunizado y sobretensiones', unit: 'ud', unitPrice: 165.98, defaultQuantity: 1, featured: true, range: 'PVP publicado 200,84 € IVA incl. · base orientativa 165,98 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Diferencial Schneider 40 A 30 mA, magnetotérmico 25 A, protector Beny tipo 2, envolvente IP65 y cableado. No añadir además otro cuadro AC.' },
    { id: 'ac-board-mono-32', group: 'electricos', category: 'Material', description: 'Cuadro AC fotovoltaico premontado monofásico 32 A · diferencial superinmunizado y sobretensiones', unit: 'ud', unitPrice: 191.90, defaultQuantity: 1, featured: true, range: 'PVP publicado 232,20 € IVA incl. · base orientativa 191,90 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Diferencial Schneider 40 A 30 mA, magnetotérmico 32 A, protector Beny tipo 2, envolvente IP65 y cableado. No añadir además otro cuadro AC.' },
    { id: 'ac-board-mono-40', group: 'electricos', category: 'Material', description: 'Cuadro AC fotovoltaico premontado monofásico 40 A · diferencial superinmunizado y sobretensiones', unit: 'ud', unitPrice: 244.53, defaultQuantity: 1, range: 'PVP publicado 295,88 € IVA incl. · base orientativa 244,53 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Variante con magnetotérmico 40 A y diferencial dimensionado según fabricante. No añadir además otro cuadro AC.' },
    { id: 'ac-board-mono-50', group: 'electricos', category: 'Material', description: 'Cuadro AC fotovoltaico premontado monofásico 50 A · diferencial superinmunizado y sobretensiones', unit: 'ud', unitPrice: 285.87, defaultQuantity: 1, range: 'PVP publicado 345,90 € IVA incl. · base orientativa 285,87 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Variante de mayor intensidad; verifica el diferencial, sección de conductores y magnetotérmico del modelo. No añadir además otro cuadro AC.' },
    { id: 'ac-board-three-10', group: 'electricos', category: 'Material', description: 'Cuadro AC fotovoltaico premontado trifásico 10 A · diferencial superinmunizado y sobretensiones', unit: 'ud', unitPrice: 261.98, defaultQuantity: 1, range: 'PVP publicado 317,00 € IVA incl. · base orientativa 261,98 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Protección 4 polos, protector AC tipo 2, envolvente estanca y cableado. No añadir además otro cuadro AC.' },
    { id: 'ac-board-three-16', group: 'electricos', category: 'Material', description: 'Cuadro AC fotovoltaico premontado trifásico 16 A · diferencial superinmunizado y sobretensiones', unit: 'ud', unitPrice: 268.60, defaultQuantity: 1, range: 'PVP publicado 325,00 € IVA incl. · base orientativa 268,60 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Protección 4 polos, magnetotérmico 16 A y protector AC tipo 2. No añadir además otro cuadro AC.' },
    { id: 'ac-board-three-20', group: 'electricos', category: 'Material', description: 'Cuadro AC fotovoltaico premontado trifásico 20 A · diferencial superinmunizado y sobretensiones', unit: 'ud', unitPrice: 271.07, defaultQuantity: 1, range: 'PVP publicado 328,00 € IVA incl. · base orientativa 271,07 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Protección 4 polos, magnetotérmico 20 A y protector AC tipo 2. No añadir además otro cuadro AC.' },
    { id: 'ac-board-three-25', group: 'electricos', category: 'Material', description: 'Cuadro AC fotovoltaico premontado trifásico 25 A · diferencial superinmunizado y sobretensiones', unit: 'ud', unitPrice: 270.66, defaultQuantity: 1, featured: true, range: 'PVP publicado 327,50 € IVA incl. · base orientativa 270,66 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Protección 4 polos, magnetotérmico 25 A y protector AC tipo 2. No añadir además otro cuadro AC.' },
    { id: 'ac-board-three-32', group: 'electricos', category: 'Material', description: 'Cuadro AC fotovoltaico premontado trifásico 32 A · diferencial superinmunizado y sobretensiones', unit: 'ud', unitPrice: 272.64, defaultQuantity: 1, featured: true, range: 'PVP publicado 329,90 € IVA incl. · base orientativa 272,64 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Protección 4 polos, magnetotérmico 32 A y protector AC tipo 2. No añadir además otro cuadro AC.' },
    { id: 'ac-board-three-40', group: 'electricos', category: 'Material', description: 'Cuadro AC fotovoltaico premontado trifásico 40 A · diferencial superinmunizado y sobretensiones', unit: 'ud', unitPrice: 342.76, defaultQuantity: 1, range: 'PVP publicado 414,74 € IVA incl. · base orientativa 342,76 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Variante de mayor intensidad; confirma polos y calibre del diferencial. No añadir además otro cuadro AC.' },
    { id: 'ac-board-three-50', group: 'electricos', category: 'Material', description: 'Cuadro AC fotovoltaico premontado trifásico 50 A · diferencial superinmunizado y sobretensiones', unit: 'ud', unitPrice: 382.56, defaultQuantity: 1, range: 'PVP publicado 462,90 € IVA incl. · base orientativa 382,56 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Variante de mayor intensidad; confirma polos y calibre del diferencial. No añadir además otro cuadro AC.' },
    { id: 'acdc-board-mono-1s-25', group: 'electricos', category: 'Material', description: 'Cuadro fotovoltaico AC/DC premontado monofásico 25 A · 1 string · 600 V', unit: 'ud', unitPrice: 270.17, defaultQuantity: 1, range: 'PVP publicado 326,90 € IVA incl. · base orientativa 270,17 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Incluye portafusibles y protección DC, diferencial 30 mA, magnetotérmico 25 A y protección AC; 1 string. No sumar cuadros AC/DC por separado.' },
    { id: 'acdc-board-mono-1s-32', group: 'electricos', category: 'Material', description: 'Cuadro fotovoltaico AC/DC premontado monofásico 32 A · 1 string · 600 V', unit: 'ud', unitPrice: 283.39, defaultQuantity: 1, range: 'PVP publicado 342,90 € IVA incl. · base orientativa 283,39 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Configuración de 1 string con protección DC y salida AC monofásica 32 A. No sumar cuadros AC/DC por separado.' },
    { id: 'acdc-board-mono-2s-25', group: 'electricos', category: 'Material', description: 'Cuadro fotovoltaico AC/DC premontado monofásico 25 A · 2 strings · 600 V', unit: 'ud', unitPrice: 330.50, defaultQuantity: 1, range: 'PVP publicado 399,90 € IVA incl. · base orientativa 330,50 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Incluye protección DC para dos strings y protección AC monofásica 25 A. No sumar cuadros AC/DC por separado.' },
    { id: 'acdc-board-mono-2s-32', group: 'electricos', category: 'Material', description: 'Cuadro fotovoltaico AC/DC premontado monofásico 32 A · 2 strings · 600 V', unit: 'ud', unitPrice: 347.02, defaultQuantity: 1, range: 'PVP publicado 419,90 € IVA incl. · base orientativa 347,02 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Incluye protección DC para dos strings y protección AC monofásica 32 A. No sumar cuadros AC/DC por separado.' },
    { id: 'acdc-board-three-2s-25', group: 'electricos', category: 'Material', description: 'Cuadro fotovoltaico AC/DC premontado trifásico 25 A · 2 strings · 600 V', unit: 'ud', unitPrice: 398.02, defaultQuantity: 1, range: 'PVP publicado 481,60 € IVA incl. · base orientativa 398,02 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Incluye protección DC de dos strings y salida AC trifásica 25 A. No sumar cuadros AC/DC por separado.' },
    { id: 'acdc-board-three-2s-32', group: 'electricos', category: 'Material', description: 'Cuadro fotovoltaico AC/DC premontado trifásico 32 A · 2 strings · 600 V', unit: 'ud', unitPrice: 402.15, defaultQuantity: 1, range: 'PVP publicado 486,60 € IVA incl. · base orientativa 402,15 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Incluye protección DC de dos strings y salida AC trifásica 32 A. No sumar cuadros AC/DC por separado.' },
    { id: 'dc-box-1s-600', group: 'electricos', category: 'Material', description: 'Cuadro DC fotovoltaico premontado · 1 string · 600 V · portafusibles y sobretensiones', unit: 'ud', unitPrice: 107.44, defaultQuantity: 1, range: 'PVP publicado 130,00 € IVA incl. · base orientativa 107,44 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Protección DC de un string en caja estanca. No incluye cuadro de salida AC.' },
    { id: 'dc-box-2s-600', group: 'electricos', category: 'Material', description: 'Cuadro DC fotovoltaico premontado · 2 strings · 600 V · portafusibles y sobretensiones', unit: 'ud', unitPrice: 172.64, defaultQuantity: 1, range: 'PVP publicado 208,90 € IVA incl. · base orientativa 172,64 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Protección DC de dos strings; confirma tensión y número de MPPT. No incluye cuadro de salida AC.' },
    { id: 'pv-cable-red-6mm', group: 'electricos', category: 'Material', description: 'Cable solar H1Z2Z2-K 1500 V, 6 mm², rojo', unit: 'm', unitPrice: 1.49, defaultQuantity: 20, range: 'PVP publicado 1,80 €/m IVA incl. · base orientativa 1,49 €/m', source: 'retailAccessories', sourceNote: RETAIL_PVP_NET_NOTE + ' Calcula la longitud real de ida y vuelta y comprueba sección, caída de tensión y exposición UV.' },
    { id: 'pv-cable-black-6mm', group: 'electricos', category: 'Material', description: 'Cable solar H1Z2Z2-K 1500 V, 6 mm², negro', unit: 'm', unitPrice: 1.49, defaultQuantity: 20, range: 'PVP publicado 1,80 €/m IVA incl. · base orientativa 1,49 €/m', source: 'retailAccessories', sourceNote: RETAIL_PVP_NET_NOTE + ' Calcula la longitud real de ida y vuelta y comprueba sección, caída de tensión y exposición UV.' },
    { id: 'pv-mc4-pair-retail', group: 'electricos', category: 'Material', description: 'Pareja de conectores fotovoltaicos macho/hembra tipo MC4 IP67', unit: 'par', unitPrice: 2.47, defaultQuantity: 2, range: 'PVP publicado 2,99 €/par IVA incl. · base orientativa 2,47 €/par', source: 'retailCables', sourceNote: RETAIL_PVP_NET_NOTE + ' Comprueba compatibilidad real entre conectores y cable antes de crimpar; no mezclar marcas si el fabricante lo prohíbe.' },
    { id: 'pv-extension-mc4-15m', group: 'electricos', category: 'Material', description: 'Pareja de extensiones solares roja/negra 6 mm² con MC4 · 1,5 m', unit: 'par', unitPrice: 20.58, defaultQuantity: 1, range: 'PVP publicado 24,90 €/par IVA incl. · base orientativa 20,58 €', source: 'retailCables', sourceNote: RETAIL_PVP_NET_NOTE + ' Un par rojo/negro con conectores en ambos extremos; no sustituye el cálculo del recorrido principal.' },
    { id: 'pv-roof-cable-entry', group: 'electricos', category: 'Material', description: 'Pasacables estanco de techo para cable solar', unit: 'ud', unitPrice: 9.01, defaultQuantity: 1, range: 'PVP publicado 10,90 € IVA incl. · base orientativa 9,01 €', source: 'retailAccessories', sourceNote: RETAIL_PVP_NET_NOTE + ' Comprueba superficie, número de cables, diámetro y sellado adecuado para la cubierta.' },
    { id: 'pv-fuse-15a-1000v', group: 'electricos', category: 'Material', description: 'Fusible cilíndrico fotovoltaico 15 A · 10×38 mm · 1000 V', unit: 'ud', unitPrice: 2.07, defaultQuantity: 2, range: 'PVP publicado 2,50 € IVA incl. · base orientativa 2,07 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Selecciona corriente y tensión conforme al módulo, string y portafusibles.' },
    { id: 'pv-fuseholder-10x38', group: 'electricos', category: 'Material', description: 'Portafusible fotovoltaico DC 10×38 mm · 1000 V · hasta 30 A', unit: 'ud', unitPrice: 2.89, defaultQuantity: 2, range: 'PVP publicado 3,50 € IVA incl. · base orientativa 2,89 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Compatible con fusible 10×38 mm; verificar tensión DC e intensidad máxima.' },
    { id: 'pv-spd-dc-600v-2p', group: 'electricos', category: 'Material', description: 'Protector de sobretensiones DC tipo 2 · 2 polos · 600 V', unit: 'ud', unitPrice: 24.71, defaultQuantity: 1, range: 'PVP publicado 29,90 € IVA incl. · base orientativa 24,71 €', source: 'retailBoards', sourceNote: RETAIL_PVP_NET_NOTE + ' Comprueba tensión máxima del string y coordinación con la protección del inversor.' },
    { id: 'meter-solis-single', group: 'electricos', category: 'Material', description: 'Medidor de energía Solis DDSD1352-C monofásico · medida directa', unit: 'ud', unitPrice: 72.31, defaultQuantity: 1, range: 'PVP publicado 87,50 € IVA incl. · base orientativa 72,31 €', source: 'retailAccessories', sourceNote: RETAIL_PVP_NET_NOTE + ' Comprueba compatibilidad con el modelo de inversor y comunicación antes de presupuestar.' },
    { id: 'meter-huawei-single', group: 'electricos', category: 'Material', description: 'Huawei Smart Power Sensor DDSU666-H monofásico', unit: 'ud', unitPrice: 87.52, defaultQuantity: 1, range: 'PVP publicado 105,90 € IVA incl. · base orientativa 87,52 €', source: 'retailAccessories', sourceNote: RETAIL_PVP_NET_NOTE + ' Para instalaciones compatibles con Huawei; verifica versión y comunicación RS485.' },
    { id: 'wifi-solis-stick', group: 'electricos', category: 'Material', description: 'Adaptador de monitorización Solis Wi-Fi Stick', unit: 'ud', unitPrice: 21.68, defaultQuantity: 1, range: 'PVP publicado 26,23 € IVA incl. · base orientativa 21,68 €', source: 'retailAccessories', sourceNote: RETAIL_PVP_NET_NOTE + ' Puede venir incluido con el inversor; comprueba el contenido del suministro.' },
    { id: 'tile-mount-kit-4', group: 'estructuras', category: 'Material', description: 'Kit de estructura coplanar atornillada Sunfer 01V4 para 4 módulos · cubierta de teja', unit: 'kit', unitPrice: 117.69, defaultQuantity: 3, quantityRule: 'panelKits4', panelWp: 450, range: 'PVP publicado 142,41 €/kit IVA incl. · base orientativa 117,69 €', source: 'retailStructures', sourceNote: RETAIL_PVP_NET_NOTE + ' Diseñado para cuatro paneles de 60/72 células colocados en vertical. Valida medidas del módulo, tipo de teja, estructura y anclajes; no lo combines con otra estructura para los mismos paneles.' },
    { id: 'installer-hour', group: 'montaje', category: 'Mano de obra', description: 'Instalador fotovoltaico · coste horario base de referencia', unit: 'horas', unitPrice: 26, defaultQuantity: 8, range: '≈26 €/hora en referencia PREOC consultada', source: 'preoc', sourceNote: 'Coste directo de referencia, no tarifa de venta; añadir estructura y margen de empresa.' },
    { id: 'commissioning', group: 'montaje', category: 'Mano de obra', description: 'Configuración de inversor, monitorización, pruebas y puesta en marcha', unit: 'servicio', unitPrice: 150, defaultQuantity: 1, range: '100–250 €/servicio', source: 'prices', sourceNote: 'No duplicar si ya está incluido en el precio de montaje por kWp o en un pack llave en mano.' },
    { id: 'site-survey', group: 'montaje', category: 'Desplazamiento', description: 'Visita técnica, toma de medidas y comprobación de cubierta', unit: 'visita', unitPrice: 85, defaultQuantity: 1, range: '60–150 €/visita', source: 'travel', sourceNote: 'Separa el desplazamiento si tu tarifa lo cobra aparte.' },
    { id: 'material-hoist', group: 'montaje', category: 'Otros', description: 'Elevación de paneles y material a cubierta con grúa o montacargas', unit: 'servicio', unitPrice: 450, defaultQuantity: 1, range: '300–700 €/servicio', source: 'prices', sourceNote: 'Añadir si el acceso no permite subir el material de forma segura por medios propios.' },
    { id: 'safety-line', group: 'montaje', category: 'Otros', description: 'Línea de vida temporal, protección colectiva y seguridad en cubierta', unit: 'jornada', unitPrice: 220, defaultQuantity: 1, range: '150–400 €/jornada', source: 'prices', sourceNote: 'Valorar según altura, riesgo, acceso y plan de seguridad de la obra.' },
    { id: 'technical-memory', group: 'gestion', category: 'Otros', description: 'Memoria técnica de diseño para autoconsumo residencial', unit: 'servicio', unitPrice: 180, defaultQuantity: 1, range: '150–300 €/servicio', source: 'market', sourceNote: 'Comprobar la documentación exigible por potencia, configuración y administración competente.' },
    { id: 'cie-certificate', group: 'gestion', category: 'Otros', description: 'Certificado de instalación eléctrica (CIE / boletín)', unit: 'servicio', unitPrice: 140, defaultQuantity: 1, range: '100–220 €/servicio', source: 'market', sourceNote: 'Precio orientativo; confirmar si está incluido en legalización o memoria técnica.' },
    { id: 'industry-registration', group: 'gestion', category: 'Otros', description: 'Registro de autoconsumo y documentación para distribuidora / industria', unit: 'servicio', unitPrice: 160, defaultQuantity: 1, range: '100–250 €/tramitación', source: 'market', sourceNote: 'Trámite orientativo; tasas o gestiones municipales pueden ir aparte.' },
    { id: 'technical-project-10kw', group: 'gestion', category: 'Otros', description: 'Proyecto técnico, dirección y legalización para instalación de mayor potencia', unit: 'servicio', unitPrice: 850, defaultQuantity: 1, range: '600–1.500 €/servicio', source: 'market', sourceNote: 'La exigencia depende de potencia, modalidad, ubicación y normativa aplicable; confirmar con técnico competente.' },
    { id: 'grant-paperwork', group: 'gestion', category: 'Otros', description: 'Preparación y seguimiento de documentación para ayudas o bonificaciones', unit: 'servicio', unitPrice: 220, defaultQuantity: 1, range: '150–400 €/expediente', source: 'prices', sourceNote: 'No incluye tasas, certificados externos ni garantiza la concesión de la ayuda.' },
    { id: 'travel-km', group: 'gestion', category: 'Desplazamiento', description: 'Kilometraje de desplazamiento técnico dentro de la isla', unit: 'km', unitPrice: 0.45, defaultQuantity: 30, range: '0,35–0,65 €/km orientativo', source: 'travel', sourceNote: 'Ajusta kilómetros de ida y vuelta y política de desplazamiento de tu empresa.' },
    { id: 'island-freight', group: 'gestion', category: 'Desplazamiento', description: 'Transporte de material / logística interinsular', unit: 'servicio', unitPrice: 180, defaultQuantity: 1, range: 'Según isla, peso y operador', source: 'travel', sourceNote: 'Precio inicial editable; sustituir por el coste real del porte, ferry, envío y manipulación.' },
    { id: 'ev-charger-7kw', group: 'equipos', category: 'Material', description: 'Cargador de vehículo eléctrico monofásico 7,4 kW con control dinámico', unit: 'ud', unitPrice: 750, defaultQuantity: 1, range: '550–1.100 €/equipo', source: 'market', sourceNote: 'Suministro orientativo; revisar longitud de línea, protecciones y compatibilidad con fotovoltaica.' },
    { id: 'ev-charger-install', group: 'montaje', category: 'Mano de obra', description: 'Instalación y configuración de cargador de vehículo eléctrico', unit: 'servicio', unitPrice: 450, defaultQuantity: 1, range: '300–800 €/servicio', source: 'prices', sourceNote: 'No incluye canalización larga, obra civil ni aumento de potencia contratada.' },
    { id: 'energy-manager', group: 'equipos', category: 'Material', description: 'Gestor energético / limitador dinámico de potencia para autoconsumo', unit: 'ud', unitPrice: 250, defaultQuantity: 1, range: '150–450 €/equipo', source: 'market', sourceNote: 'Comprueba compatibilidad con inversor, cargador, contador y cargas gestionables.' },
    { id: 'maintenance-visit', group: 'mantenimiento', category: 'Mano de obra', description: 'Revisión preventiva anual de instalación fotovoltaica', unit: 'servicio', unitPrice: 190, defaultQuantity: 1, range: '150–300 €/visita', source: 'prices', sourceNote: 'Definir inspecciones, reapriete, medidas eléctricas y exclusiones del servicio.' },
    { id: 'panel-cleaning', group: 'mantenimiento', category: 'Mano de obra', description: 'Limpieza técnica de módulo fotovoltaico', unit: 'ud', unitPrice: 8, defaultQuantity: 12, panelWp: 450, quantityRule: 'panels', range: '6–12 €/módulo', source: 'prices', sourceNote: 'Valorar acceso, altura, suciedad, seguridad y disponibilidad de agua adecuada.' },
    { id: 'inverter-diagnostic', group: 'mantenimiento', category: 'Mano de obra', description: 'Diagnóstico de avería, revisión de alarmas y pruebas de inversor', unit: 'servicio', unitPrice: 120, defaultQuantity: 1, range: '80–200 €/visita', source: 'prices', sourceNote: 'No incluye repuestos, desplazamiento extraordinario ni reparación de otros equipos.' },
    { id: 'battery-health-check', group: 'mantenimiento', category: 'Mano de obra', description: 'Revisión de batería, BMS, comunicaciones y capacidad disponible', unit: 'servicio', unitPrice: 95, defaultQuantity: 1, range: '70–180 €/revisión', source: 'prices', sourceNote: 'Servicio condicionado a herramientas y datos disponibles del fabricante.' }
  ];
  const ISLAND_CENTERS = {
    'Gran Canaria': [27.96, -15.57], Tenerife: [28.27, -16.64], Lanzarote: [29.03, -13.64], Fuerteventura: [28.36, -14.05],
    'La Palma': [28.66, -17.86], 'La Gomera': [28.12, -17.22], 'El Hierro': [27.74, -18.03], 'La Graciosa': [29.23, -13.50]
  };
  const TITLES = { dashboard: 'Resumen', cola: 'Contactar hoy', myday: 'Mi día', agenda: 'Agenda', visits: 'Visitas', leads: 'Leads', clients: 'Clientes', works: 'Obras', tasks: 'Tareas', incidents: 'Incidencias', maintenance: 'Mantenimiento', checklists: 'Checklists', quotes: 'Presupuestos', finance: 'Facturas y gastos', documents: 'Documentos', reports: 'Informes', team: 'Equipo', settings: 'Ajustes' };
  const TASK_CATEGORIES = ['General', 'Incidencia', 'Mantenimiento', 'Checklist'];
  const STATUS = {
    lead: ['Nuevo', 'Contactado', 'Cualificado', 'Propuesta enviada', 'Ganado', 'Perdido'],
    work: ['Pendiente', 'Planificada', 'En curso', 'Pausada', 'Terminada', 'Entregada', 'Cancelada'],
    task: ['Pendiente', 'En curso', 'En espera', 'En revisión', 'Hecha', 'Cancelada'],
    quote: ['Borrador', 'Enviada', 'Aceptada', 'Rechazada', 'Vencida'],
    invoice: ['Borrador', 'Emitida', 'Parcial', 'Pagada', 'Vencida']
  };
  const $ = (s, root) => (root || document).querySelector(s);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const nowIso = () => new Date().toISOString();
  const dateKey = (d) => { const x = d || new Date(); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  let today = dateKey();
  const money = (v) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(Number(v) || 0);
  const parsedNumber = (v) => {
    let value = String(v == null ? '' : v).trim().replace(/[\s€]/g, '');
    if (!value) return null;
    if (!/^-?[\d.,]+$/.test(value)) return null;
    const comma = value.lastIndexOf(',');
    const dot = value.lastIndexOf('.');
    if (comma >= 0 && dot >= 0) value = comma > dot ? value.replace(/\./g, '').replace(',', '.') : value.replace(/,/g, '');
    else if (comma >= 0) value = value.replace(/,/g, '.');
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  };
  const num = (v) => parsedNumber(v) == null ? 0 : parsedNumber(v);
  const dateFmt = (v, options) => { if (!v) return '—'; const d = new Date(String(v).slice(0, 10) + 'T12:00:00'); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-ES', options || { day: '2-digit', month: 'short', year: 'numeric' }); };
  const safeHref = (value) => { try { const u = new URL(String(value || ''), location.href); return ['https:', 'http:', 'mailto:'].includes(u.protocol) ? u.href : '#'; } catch (_) { return '#'; } };
  const monthFmt = (v) => v ? new Date(v + '-01T12:00:00').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }) : '';
  const optionHtml = (items, selected, emptyLabel) => '<option value="">' + esc(emptyLabel || 'Sin asignar') + '</option>' + items.map(x => '<option value="' + esc(x.id) + '"' + (String(x.id) === String(selected || '') ? ' selected' : '') + '>' + esc(x.name || x.title || 'Sin nombre') + '</option>').join('');
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const isHexColor = value => /^#[0-9a-f]{6}$/i.test(String(value || ''));
  function normalizeBranding(value) {
    const source = value && typeof value === 'object' ? value : {};
    const palette = BRAND_PALETTES.find(item => item.id === source.palette) || BRAND_PALETTES[0];
    const monogram = String(source.monogram || 'GC').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/gi, '').slice(0, 3).toUpperCase() || 'GC';
    const logoData = typeof source.logoData === 'string' && source.logoData.length <= 1250000 && /^data:image\/(?:png|webp|jpe?g);base64,/i.test(source.logoData) ? source.logoData : '';
    return {
      appName: String(source.appName || 'Gestión Clientes').trim().slice(0, 40) || 'Gestión Clientes',
      tagline: String(source.tagline == null ? 'CLIENTES · OBRAS · FOTOVOLTAICA' : source.tagline).trim().slice(0, 54),
      palette: BRAND_PALETTES.some(item => item.id === source.palette) ? source.palette : source.palette === 'custom' ? 'custom' : 'solar',
      primaryColor: isHexColor(source.primaryColor) ? source.primaryColor : palette.primary,
      secondaryColor: isHexColor(source.secondaryColor) ? source.secondaryColor : palette.secondary,
      monogram,
      iconSymbol: BRAND_ICON_SYMBOLS.some(item => item.id === source.iconSymbol) ? source.iconSymbol : 'panel',
      iconShape: BRAND_ICON_SHAPES.some(item => item.id === source.iconShape) ? source.iconShape : 'rounded',
      logoBackground: ['dark', 'light', 'transparent'].includes(source.logoBackground) ? source.logoBackground : 'dark',
      logoData
    };
  }
  const emptyData = () => ({ version: 1, company: { name: '', taxId: '', phone: '', email: '', address: '', currency: 'EUR', taxName: 'IGIC', taxRate: 7, laborOfficialCost: '', laborHelperCost: '', owner: '', branding: normalizeBranding({}), quoteCatalog: [], coelcaCatalog: [] }, leads: [], clients: [], works: [], tasks: [], quotes: [], invoices: [], payments: [], expenses: [], events: [], documents: [], team: [], _meta: { deleted: {}, syncConflicts: [], resolvedConflicts: {} } });

  function normalize(input) {
    const source = input && typeof input === 'object' ? input : {};
    const out = emptyData();
    Object.assign(out.company, source.company && typeof source.company === 'object' ? source.company : {});
    out.company.branding = normalizeBranding(out.company.branding);
    out.company.quoteCatalog = Array.isArray(out.company.quoteCatalog) ? out.company.quoteCatalog.filter(item => item && item.description).map((item, index) => Object.assign({ id: 'personal-' + (index + 1), group: 'personal', personal: true, category: 'Otros', unit: 'ud', unitPrice: 0, defaultQuantity: 1, source: 'custom', sourceNote: 'Tarifa guardada por la empresa.' }, item)) : [];
    out.company.coelcaCatalog = Array.isArray(out.company.coelcaCatalog) ? out.company.coelcaCatalog.filter(item => item && item.description && num(item.unitCost) >= 0).map(item => Object.assign({ unit: 'ud', source: 'coelca', costBasis: 'net' }, item)) : [];
    // Migrate the old mainland IVA default to the general Canary Islands IGIC rate.
    if (!source.company || !source.company.taxName) {
      out.company.taxName = 'IGIC';
      if (source.company && num(source.company.taxRate) === 21) out.company.taxRate = 7;
    }
    COLLECTIONS.forEach(k => { out[k] = Array.isArray(source[k]) ? source[k].filter(x => x && x.id != null).map(x => Object.assign({}, x, { id: String(x.id) })) : []; });
    out.tasks.forEach(task => { if (!TASK_CATEGORIES.includes(task.category)) task.category = 'General'; });
    ['quotes', 'invoices'].forEach(k => out[k].forEach(item => {
      if (item.taxRate == null) item.taxRate = out.company.taxRate;
      if (!item.taxName) item.taxName = num(item.taxRate) === 21 ? 'Impuesto anterior' : out.company.taxName;
      if (item.status === 'Borrador' && num(item.taxRate) === 21 && (!source.company || !source.company.taxName)) {
        item.taxRate = out.company.taxRate;
        item.taxName = out.company.taxName;
      }
    }));
    out._meta = source._meta && typeof source._meta === 'object' ? source._meta : { deleted: {} };
    if (!out._meta.deleted) out._meta.deleted = {};
    if (!Array.isArray(out._meta.syncConflicts)) out._meta.syncConflicts = [];
    if (!out._meta.resolvedConflicts || typeof out._meta.resolvedConflicts !== 'object') out._meta.resolvedConflicts = {};
    return out;
  }

  let storageRecoveryRequired = false;
  let storageRecoveredFromBridge = false;
  const validStoredData = raw => {
    try { return CORE.inspectBackup(JSON.parse(raw)).valid; } catch (_) { return false; }
  };

  const bridgeKeys = new Set([KEY, KEY + '_owner', KEY + '_theme', KEY + '_reminders', KEY + '_reminders_shown', KEY + '_sync_base', KEY + '_replace_cloud_pending', KEY + '_cloud_at', 'gestion_clientes_inbox_v1']);

  const isBridgeKey = key => bridgeKeys.has(key) || String(key).startsWith('gestion-clientes.quote-draft.');

  function canUseCloudData(user) {
    if (!user || !user.id) return false;
    const owner = localStorage.getItem(KEY + '_owner');
    if (owner) return owner === user.id;
    localStorage.setItem(KEY + '_owner', user.id);
    mirrorBridgeStorage();
    return true;
  }

  const accountMismatch = 'Estos datos locales pertenecen a otra cuenta. Vuelve a entrar con la cuenta original o usa otro perfil para la nueva cuenta.';

  function restoreBridgeStorage() {
    const bridge = window.AndroidBridge || window.GestionClientesDesktopBridge;
    if (!bridge || typeof bridge.getLocalStorageSnapshot !== 'function') return;
    try {
      const snapshot = JSON.parse(bridge.getLocalStorageSnapshot() || '{}');
      Object.keys(snapshot).forEach(key => {
        if (!isBridgeKey(key) || typeof snapshot[key] !== 'string') return;
        const current = localStorage.getItem(key);
        if (current === null && key !== KEY) localStorage.setItem(key, snapshot[key]);
        if (key === KEY && (!current || !validStoredData(current)) && validStoredData(snapshot[key])) {
          if (current) {
            try { localStorage.setItem(KEY + '_damaged_' + Date.now(), current); } catch (_) {}
          }
          localStorage.setItem(key, snapshot[key]);
          storageRecoveredFromBridge = true;
        }
      });
    } catch (_) {}
  }
  restoreBridgeStorage();
  let data = load();
  let view = storageRecoveryRequired ? 'settings' : (new URLSearchParams(location.search).get('recordatorios') === '1' ? 'myday' : 'dashboard');
  let searchText = '';
  let filterValue = 'all';
  let supa = null;
  let cloudUser = null;
  let cloudProblem = '';
  let cloudSetupRequired = false;
  let cloudEmailDraft = '';
  let syncTimer = null;
  let cloudBusy = false;
  let cloudSyncPending = false;
  let cloudSyncPendingForce = false;
  let cloudRaceRetryCount = 0;
  let cloudRefreshPending = false;
  let replaceCloudOnNextSync = false;
  try { replaceCloudOnNextSync = localStorage.getItem(KEY + '_replace_cloud_pending') === '1'; } catch (_) {}
  let saveRequestSequence = 0;
  let downloadQueue = Promise.resolve();
  const pendingNativeSaves = new Map();
  let settingsTab = storageRecoveryRequired ? 'datos' : 'empresa';
  let agendaMonth = today.slice(0, 7);
  let myDayDate = today;
  let islandFilter = 'all';
  let brandLogoDraft = '';
  let brandIconCacheKey = '';
  let brandIconCacheData = '';
  const viewModes = { leads: 'board', works: 'board', tasks: 'board' };
  let activeDrag = null;
  let touchDrag = null;
  let suppressKanbanClickUntil = 0;

  function load() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); }
    catch (err) {
      storageRecoveryRequired = true;
      console.error('No se puede leer el almacenamiento local de Gestión Clientes.', err);
      return emptyData();
    }
    if (!raw) return emptyData();
    if (!validStoredData(raw)) {
      try { localStorage.setItem(KEY + '_damaged_' + Date.now(), raw); } catch (_) {}
      storageRecoveryRequired = true;
      console.error('Los datos locales no tienen el formato esperado. Se han conservado para recuperación.');
      return emptyData();
    }
    try {
      return normalize(JSON.parse(raw));
    } catch (err) {
      console.error('No se pudieron cargar los datos locales de Gestión Clientes.', err);
      storageRecoveryRequired = true;
      return emptyData();
    }
  }

  function save(scheduleSync) {
    if (storageRecoveryRequired) {
      toast('No se han guardado cambios porque los datos locales necesitan recuperación. Restaura una copia válida primero.', 'bad');
      return false;
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      mirrorBridgeStorage();
      queueReminderRefresh();
      $('#sync-label').textContent = 'Guardado en este dispositivo';
      $('#sync-pill').dataset.state = 'local';
      if (scheduleSync !== false && cloudUser) {
        clearTimeout(syncTimer);
        syncTimer = setTimeout(() => syncCloud(false), 900);
      }
      return true;
    } catch (err) {
      toast('No se pudieron guardar los cambios. Libera espacio o exporta una copia.', 'bad');
      return false;
    }
  }

  function commitChange(mutate) {
    const previous = clone(data);
    mutate();
    if (save()) return true;
    data = previous;
    return false;
  }

  function mirrorBridgeStorage() {
    const snapshot = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (isBridgeKey(key)) snapshot[key] = localStorage.getItem(key);
      }
      const serialized = JSON.stringify(snapshot);
      if (window.AndroidBridge && typeof window.AndroidBridge.saveLocalStorage === 'function') window.AndroidBridge.saveLocalStorage(serialized);
      if (window.GestionClientesDesktopBridge && typeof window.GestionClientesDesktopBridge.saveLocalStorage === 'function') window.GestionClientesDesktopBridge.saveLocalStorage(serialized);
    } catch (_) {}
  }

  function toast(message, kind) {
    const node = document.createElement('div');
    node.className = 'toast ' + (kind || '');
    node.textContent = message;
    $('#toast-root').appendChild(node);
    setTimeout(() => node.remove(), 3400);
  }

  function updateNavigationState() {
    const brandSettingsOpen = view === 'settings' && settingsTab === 'marca';
    $$('.nav-item').forEach(button => button.classList.toggle('active', brandSettingsOpen
      ? button.dataset.action === 'settings-tab' && button.dataset.tab === 'marca'
      : button.dataset.view === view));
  }

  function setView(next) {
    view = next;
    searchText = '';
    filterValue = 'all';
    islandFilter = 'all';
    if (next === 'myday') myDayDate = today;
    closeGlobalSearch(true);
    updateNavigationState();
    $('#crumb-title').textContent = TITLES[view] || 'Resumen';
    $('#sidebar').classList.remove('open');
    render();
  }
  function applyTheme() {
    const theme = localStorage.getItem(KEY + '_theme') === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    const themeColor = $('meta[name="theme-color"]');
    if (themeColor) themeColor.content = normalizeBranding(data.company.branding).primaryColor;
    const toggle = $('#theme-toggle');
    if (toggle) {
      const nextTheme = theme === 'dark' ? 'claro' : 'oscuro';
      toggle.textContent = theme === 'dark' ? '☼' : '☾';
      toggle.setAttribute('aria-label', 'Activar modo ' + nextTheme);
      toggle.title = 'Activar modo ' + nextTheme;
    }
  }
  function toggleTheme() {
    localStorage.setItem(KEY + '_theme', document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
    applyTheme();
  }
  function normalizeSearchText(value) {
    return String(value == null ? '' : value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
  }
  function globalSearchMatches(query) {
    const types = [
      ['lead', 'Lead', data.leads], ['client', 'Cliente', data.clients], ['work', 'Obra', data.works],
      ['task', 'Tarea', data.tasks], ['quote', 'Presupuesto', data.quotes], ['invoice', 'Factura', data.invoices],
      ['document', 'Documento', data.documents]
    ];
    const q = normalizeSearchText(query);
    return types.flatMap(([type, label, rows]) => rows.map(item => {
      const title = item.name || item.company || item.title || item.number || item.kind || 'Sin título';
      const relation = [clientName(item.clientId), workName(item.workId)].filter(Boolean).join(' · ');
      const detail = type === 'lead' ? [item.company, item.phone, item.email, item.stage].filter(Boolean).join(' · ')
        : type === 'client' ? [item.company, item.phone, item.email].filter(Boolean).join(' · ')
        : type === 'work' ? [clientName(item.clientId), item.status, item.address].filter(Boolean).join(' · ')
        : type === 'task' ? [relation, item.status, item.due ? dateFmt(item.due) : ''].filter(Boolean).join(' · ')
        : type === 'quote' || type === 'invoice' ? [relation, item.status, item.number].filter(Boolean).join(' · ')
        : [relation, item.kind].filter(Boolean).join(' · ');
      const history = ['lead', 'client', 'work'].includes(type) ? activitiesFor(type, item) : [];
      const conversation = history.find(activity => normalizeSearchText(activity.summary).includes(q));
      const haystack = normalizeSearchText(JSON.stringify(item) + ' ' + relation);

      if (!haystack.includes(q) && !conversation) return null;
      const titleMatch = normalizeSearchText(title);
      const rank = titleMatch === q ? 0 : titleMatch.startsWith(q) ? 1 : titleMatch.includes(q) ? 2 : 3;
      return { type, label, item, title, detail: conversation ? String(conversation.summary).slice(0, 130) : detail, rank };
    })).filter(Boolean).sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title, 'es')).slice(0, 7);
  }
  function renderGlobalSearch(query) {
    const input = $('#global-search-input');
    const results = $('#global-search-results');
    if (!input || !results) return;
    const value = String(query || '').trim();
    if (!value) {
      results.innerHTML = '<div class="global-search-empty">Busca un nombre, teléfono o palabra de una conversación.</div>';
      results.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      return;
    }
    const matches = globalSearchMatches(value);
    results.innerHTML = matches.length ? matches.map(result => '<button type="button" role="option" class="global-search-result" data-action="detail" data-type="' + result.type + '" data-id="' + esc(result.item.id) + '"><span class="global-result-mark" aria-hidden="true">' + esc(result.label.slice(0, 1)) + '</span><span class="global-result-copy"><strong>' + esc(result.title) + '</strong><small>' + esc(result.label + (result.detail ? ' · ' + result.detail : '')) + '</small></span><span class="global-result-arrow" aria-hidden="true">↵</span></button>').join('') : '<div class="global-search-empty">No hay resultados para «' + esc(value) + '».</div>';
    results.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }
  function closeGlobalSearch(clear) {
    const input = $('#global-search-input');
    const results = $('#global-search-results');
    if (clear && input) input.value = '';
    if (results) results.hidden = true;
    if (input) input.setAttribute('aria-expanded', 'false');
  }
  function $$(s, root) { return Array.from((root || document).querySelectorAll(s)); }
  function clientName(id) { const x = data.clients.find(r => r.id === id); return x ? (x.company || x.name) : ''; }
  function workName(id) { const x = data.works.find(r => r.id === id); return x ? x.name : ''; }
  function teamName(id) { const x = data.team.find(r => r.id === id); return x ? x.name : ''; }
  function siteCoordinates(record) {
    if (!record || record.latitude == null || record.longitude == null || record.latitude === '' || record.longitude === '') return null;
    const latitude = Number(String(record.latitude).replace(',', '.'));
    const longitude = Number(String(record.longitude).replace(',', '.'));
    return Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? [latitude, longitude] : null;
  }
  function siteIsland(record, relatedWork, client) { return (record && record.island) || (relatedWork && relatedWork.island) || (client && client.island) || ''; }
  function solarWorkLocation(work, client) {
    const lead = data.leads.find(row => row.id === work.sourceLeadId || (client && row.id === client.sourceLeadId)) || null;
    const address = work.address || (client && client.address) || (lead && lead.address) || '';
    const sameAddress = (left, right) => !!left && !!right && normalizeSearchText(left) === normalizeSearchText(right);
    const workHasAddress = !!String(work.address || '').trim();
    const clientCoordinatesMatch = !workHasAddress || sameAddress(work.address, client && client.address);
    const leadCoordinatesMatch = !workHasAddress || sameAddress(work.address, lead && lead.address);
    const coords = siteCoordinates(work) || (clientCoordinatesMatch && siteCoordinates(client)) || (leadCoordinatesMatch && siteCoordinates(lead)) || null;
    return { address, island: work.island || (client && client.island) || (lead && lead.island) || '', coords, lead };
  }
  function inferCanaryIsland(address, preferredIsland) {
    const text = normalizeSearchText(address);
    const preferred = normalizeSearchText(preferredIsland);
    const clues = {
      'Gran Canaria': ['gran canaria', 'las palmas de gran canaria', 'maspalomas', 'vecindario', 'telde', 'arucas', 'galdar', 'agaete', 'ingenio', 'aguimes', 'mogan', 'san bartolome de tirajana', 'santa lucia de tirajana'],
      Tenerife: ['tenerife', 'santa cruz de tenerife', 'la laguna', 'san cristobal de la laguna', 'adeje', 'arona', 'los cristianos', 'granadilla de abona', 'puerto de la cruz', 'icod de los vinos', 'la orotava', 'candelaria'],
      Lanzarote: ['lanzarote', 'arrecife', 'puerto del carmen', 'playa blanca', 'teguise', 'san bartolome lanzarote', 'haria', 'tinajo', 'yaiza', 'tias'],
      Fuerteventura: ['fuerteventura', 'puerto del rosario', 'corralejo', 'la oliva', 'morro jable', 'costa calma', 'pajara', 'antigua', 'tuineje'],
      'La Palma': ['la palma', 'santa cruz de la palma', 'los llanos de aridane', 'los llanos', 'el paso', 'breña alta', 'breña baja', 'san andres y sauces'],
      'La Gomera': ['la gomera', 'san sebastian de la gomera', 'valle gran rey', 'vallehermoso', 'hermigua', 'alajero'],
      'El Hierro': ['el hierro', 'valverde', 'frontera', 'el pinar'],
      'La Graciosa': ['la graciosa', 'caleta de sebo']
    };
    for (const island of CANARY_ISLANDS) {
      if (text.includes(normalizeSearchText(island))) return island;
      if ((clues[island] || []).some(clue => text.includes(normalizeSearchText(clue)))) return island;
    }
    for (const island of CANARY_ISLANDS) if (preferred.includes(normalizeSearchText(island))) return island;
    return '';
  }
  function siteAddress(record, relatedWork, client) { return (record && record.address) || (relatedWork && relatedWork.address) || (client && client.address) || ''; }
  function mapDestination(record, address, island) {
    const coords = siteCoordinates(record);
    return coords ? coords[0] + ',' + coords[1] : [address, island, 'Canarias, España'].filter(Boolean).join(', ');
  }
  function directionsUrl(record, address, island) {
    const destination = mapDestination(record, address, island);
    return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(destination) + '&travelmode=driving';
  }
  function grafcanViewerUrl(record, island) {
    const coords = siteCoordinates(record) || ISLAND_CENTERS[island] || [28.30, -15.60];
    const params = new URLSearchParams({ config: GRAFCAN_CONFIG_URL, lat: String(coords[0]), lng: String(coords[1]), zoom: siteCoordinates(record) ? '16' : island ? '11' : '8' });
    return 'https://visor-incrustable.devops.grafcan.es/?' + params.toString();
  }
  function phoneDigits(value) {
    let digits = String(value || '').replace(/\D/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.length === 9) digits = '34' + digits;
    return digits;
  }
  function whatsappUrl(phone, message) {
    const digits = phoneDigits(phone);
    return digits.length >= 11 ? 'https://wa.me/' + digits + '?text=' + encodeURIComponent(message) : '';
  }
  function clientArrivalMessage(client, work, address) {
    const recipient = client && (client.name || client.company) || 'buenos días';
    const destination = work && work.name || address || 'la obra';
    return 'Hola ' + recipient + ', voy de camino a ' + destination + (address && work && work.name ? ' (' + address + ')' : '') + '. Te aviso si cambia la hora. · ' + (data.company.name || 'Tu empresa');
  }
  function roundMoney(value) { return Math.round((num(value) + Number.EPSILON) * 100) / 100; }
  function quoteLineTotal(item) { return roundMoney(Math.max(0, num(item.quantity)) * Math.max(0, num(item.unitPrice))); }
  function coelcaCostRecordForLine(item) {
    const costs = data.company.coelcaCatalog || [];
    const reference = String(item && (item.coelcaReference || item.reference) || '').trim();
    if (reference) {
      const byReference = costs.find(row => String(row.reference || '').trim().toLowerCase() === reference.toLowerCase());
      if (byReference) return byReference;
    }
    const description = normalizeSearchText(item && item.description || '');
    const unit = normalizeSearchText(item && item.unit || '');
    if (!description) return null;
    return costs.find(row => normalizeSearchText(row.description) === description && normalizeSearchText(row.unit || 'ud') === unit) || null;
  }
  function quoteUnitCost(item) {
    if (!item) return null;
    if (item.unitCost != null && String(item.unitCost).trim() !== '') return Math.max(0, num(item.unitCost));
    const supplierRow = coelcaCostRecordForLine(item);
    if (supplierRow) return Math.max(0, num(supplierRow.unitCost));
    const description = normalizeSearchText(item.description || '');
    if (description.includes('oficial de 1 electricista') || description.includes('oficial 1 electricista')) return data.company.laborOfficialCost !== '' && data.company.laborOfficialCost != null ? Math.max(0, num(data.company.laborOfficialCost)) : 25.52;
    if (description.includes('ayudante electricista')) return data.company.laborHelperCost !== '' && data.company.laborHelperCost != null ? Math.max(0, num(data.company.laborHelperCost)) : 23.54;
    const catalogItem = SOLAR_QUOTE_CATALOG.find(row =>
      normalizeSearchText(row.description) === description && normalizeSearchText(row.unit || 'ud') === normalizeSearchText(item.unit || 'ud') && row.unitCost != null
    );
    return catalogItem ? Math.max(0, num(catalogItem.unitCost)) : null;
  }
  function quoteUnitCostSource(item) {
    if (item && item.unitCostSource) return String(item.unitCostSource);
    const supplierRow = coelcaCostRecordForLine(item);
    if (supplierRow) return 'Coelca · ' + (supplierRow.reference ? 'ref. ' + supplierRow.reference : 'coste importado') + (supplierRow.sourceFile ? ' · ' + supplierRow.sourceFile : '') + (supplierRow.sourceDate ? ' · tarifa ' + supplierRow.sourceDate : '');
    const description = normalizeSearchText(item && item.description || '');
    if (description.includes('oficial de 1 electricista') || description.includes('oficial 1 electricista')) return data.company.laborOfficialCost !== '' && data.company.laborOfficialCost != null ? 'Coste real oficial configurado por la empresa' : 'CYPE · coste directo de referencia (ajustable)';
    if (description.includes('ayudante electricista')) return data.company.laborHelperCost !== '' && data.company.laborHelperCost != null ? 'Coste real ayudante configurado por la empresa' : 'CYPE · coste directo de referencia (ajustable)';
    const catalogItem = SOLAR_QUOTE_CATALOG.find(row => normalizeSearchText(row.description) === description && row.unitCost != null);
    return catalogItem ? (SOLAR_PRICE_SOURCES[catalogItem.source] || {}).label || 'Coste de referencia' : '';
  }
  function quoteCostTotal(item) { return roundMoney(Math.max(0, num(item.quantity)) * Math.max(0, quoteUnitCost(item))); }
  function quoteBase(items) { return roundMoney((items || []).reduce((sum, item) => sum + quoteLineTotal(item), 0)); }
  function quoteProfitStats(items, base) {
    const lines = (items || []).filter(item => item && (
      String(item.description || '').trim() ||
      String(item.quantity == null ? '' : item.quantity).trim() ||
      String(item.unitPrice == null ? '' : item.unitPrice).trim() ||
      String(item.unitCost == null ? '' : item.unitCost).trim()
    ));
    if (!lines.length) return { state: 'empty', lineCount: 0, missingCosts: 0, incompleteLines: 0, costKnown: 0 };
    const missingCosts = lines.filter(item => item.invalidCost || quoteUnitCost(item) == null).length;
    const incompleteLines = lines.filter(item =>
      !String(item.description || '').trim() ||
      num(item.quantity) <= 0 ||
      !String(item.unit || '').trim() ||
      item.invalidPrice ||
      item.unitPrice == null ||
      String(item.unitPrice).trim() === ''
    ).length;
    const costKnown = roundMoney(lines.reduce((sum, item) => item.invalidCost || quoteUnitCost(item) == null ? sum : sum + quoteCostTotal(item), 0));
    if (missingCosts || incompleteLines) return { state: 'incomplete', lineCount: lines.length, missingCosts, incompleteLines, costKnown };
    const grossProfit = roundMoney(num(base) - costKnown);
    return {
      state: 'ready',
      lineCount: lines.length,
      missingCosts: 0,
      incompleteLines: 0,
      costKnown,
      grossProfit,
      marginRate: num(base) > 0 ? Math.round(grossProfit / num(base) * 1000) / 10 : 0
    };
  }
  function quoteProfitSummaryMarkup() {
    return '<section class="quote-profit-summary" data-quote-profit-summary data-state="empty" aria-live="polite"><div class="quote-profit-head"><div><p class="eyebrow">CONTROL INTERNO · PRIVADO</p><h3>Rentabilidad estimada</h3><p data-profit-status>Importa la tarifa de Coelca o añade costes de compra para calcular tu beneficio.</p></div><span class="quote-profit-badge" data-profit-badge>Sin calcular</span></div><div class="quote-profit-metrics"><div><span data-profit-cost-label>Costes directos registrados</span><strong data-profit-cost>—</strong></div><div><span data-profit-gross-label>Beneficio bruto estimado</span><strong data-profit-gross>—</strong></div><div><span>Margen sobre la base</span><strong data-profit-margin>—</strong></div></div><p class="quote-profit-note">Base de venta sin IGIC menos los costes directos registrados. No incluye gastos generales, financiación ni impuestos sobre beneficios. Configura el coste real de tu equipo en Ajustes → Empresa; si lo dejas vacío se usan referencias CYPE. Los costes nunca se envían al cliente.</p></section>';
  }
  function updateQuoteProfitSummary(root, stats) {
    if (!root || !stats) return;
    root.dataset.state = stats.state;
    const status = $('[data-profit-status]', root);
    const badge = $('[data-profit-badge]', root);
    const costLabel = $('[data-profit-cost-label]', root);
    const cost = $('[data-profit-cost]', root);
    const grossLabel = $('[data-profit-gross-label]', root);
    const gross = $('[data-profit-gross]', root);
    const margin = $('[data-profit-margin]', root);
    if (stats.state === 'empty') {
      if (status) status.textContent = 'Importa los costes de Coelca y añade las partidas de compra necesarias.';
      if (badge) badge.textContent = 'Sin calcular';
      if (costLabel) costLabel.textContent = 'Costes directos registrados';
      if (cost) cost.textContent = '—';
      if (grossLabel) grossLabel.textContent = 'Beneficio bruto estimado';
      if (gross) gross.textContent = '—';
      if (margin) margin.textContent = '—';
      return;
    }
    if (stats.state === 'incomplete') {
      const messages = [];
      if (stats.missingCosts) messages.push('Falta el coste de compra en ' + stats.missingCosts + (stats.missingCosts === 1 ? ' partida' : ' partidas'));
      if (stats.incompleteLines) messages.push('Completa la descripción, cantidad y precio de venta en ' + stats.incompleteLines + (stats.incompleteLines === 1 ? ' partida' : ' partidas'));
      if (status) status.textContent = messages.join('. ') + '.';
      if (badge) badge.textContent = 'Costes pendientes';
      if (costLabel) costLabel.textContent = 'Costes cargados (parcial)';
      if (cost) cost.textContent = stats.costKnown > 0 ? money(stats.costKnown) : '—';
      if (grossLabel) grossLabel.textContent = 'Beneficio bruto estimado';
      if (gross) gross.textContent = '—';
      if (margin) margin.textContent = '—';
      return;
    }
    const negative = stats.grossProfit < 0;
    root.dataset.state = negative ? 'loss' : 'ready';
    if (status) status.textContent = negative ? 'Los costes de compra y mano de obra superan la base del presupuesto.' : 'Todos los costes directos de estas partidas están registrados.';
    if (badge) badge.textContent = (negative ? 'Pérdida bruta · ' : 'Margen bruto · ') + solarNumber(stats.marginRate) + '%';
    if (costLabel) costLabel.textContent = 'Costes directos registrados';
    if (cost) cost.textContent = money(stats.costKnown);
    if (grossLabel) grossLabel.textContent = negative ? 'Pérdida bruta estimada' : 'Beneficio bruto estimado';
    if (gross) gross.textContent = money(Math.abs(stats.grossProfit));
    if (margin) margin.textContent = solarNumber(stats.marginRate) + '%';
  }
  function taxAmount(row) { return roundMoney(Math.max(0, num(row.amount)) * Math.max(0, num(row.taxRate)) / 100); }
  function total(row) { return roundMoney(Math.max(0, num(row.amount)) + taxAmount(row)); }
  function paidFor(invoice) { return data.payments.filter(p => p.invoiceId === invoice.id).reduce((s, p) => s + num(p.amount), 0); }
  function outstanding(invoice) { return invoice.status === 'Borrador' ? 0 : Math.max(0, total(invoice) - paidFor(invoice)); }
  function statusClass(status) {
    const s = String(status || '').toLowerCase();
    if (/ganado|terminada|hecha|pagada|aceptada/.test(s)) return 'green';
    if (/curso|enviada|emitida|parcial|cualificado/.test(s)) return 'blue';
    if (/vencid|perdid|cancelad|rechazad|pausad/.test(s)) return 'red';
    if (/propuesta|contactado|planific|borrador|espera|revisión|revision/.test(s)) return 'yellow';
    if (/nuevo|pendiente/.test(s)) return 'lime';
    return '';
  }
  function isTaskOpen(task) { return !['Hecha', 'Cancelada'].includes(task && task.status); }
  function taskStatusButton(id, status) {
    const reopen = ['Hecha', 'Cancelada'].includes(status);
    return '<button type="button" class="btn btn-sm" data-action="toggle-task" data-id="' + esc(id) +
      '" data-status="' + (reopen ? 'Pendiente' : 'Hecha') + '">' + (reopen ? 'Reabrir tarea' : 'Marcar como hecha') + '</button>';
  }

  function isEventOpen(event) { return !['Realizada', 'Cancelada'].includes(event.status); }

  function nextWorkflowAction(type, item) {
    if (type === 'event') return isEventOpen(item) ? 'Marcar como realizada' : 'Reabrir cita';
    if (type === 'work') {
      if (['Pendiente', 'Planificada'].includes(item.status)) return 'Iniciar instalación';
      if (item.status === 'Pausada') return 'Reanudar instalación';
      if (item.status === 'En curso') return 'Marcar instalación terminada';
    }
    if (type === 'invoice' && item.status === 'Borrador') return 'Emitir factura';
    if (type === 'quote' && item.status === 'Borrador') return 'Marcar como enviado';
    if (type === 'quote' && item.status === 'Enviada') return 'Marcar como aceptado';
    if (type === 'lead' && item.nextDate && !['Ganado', 'Perdido'].includes(item.stage)) return 'Marcar seguimiento hecho';
    return '';
  }

  function workflowButton(type, item) {
    const label = nextWorkflowAction(type, item);
    return label ? '<button type="button" class="btn btn-sm" data-action="advance-workflow" data-type="' + esc(type) +
      '" data-id="' + esc(item.id) + '" data-step="' + esc(label) + '">' + esc(label) + '</button>' : '';
  }


  function badge(status) { return '<span class="badge ' + statusClass(status) + '">' + esc(status || 'Sin estado') + '</span>'; }
  function selected(arr, id, empty) {
    const found = arr.find(x => String(x.id) === String(id));
    return found ? (found.company || found.name || found.title) : (empty || 'Sin asignar');
  }
  function personOption() { return data.team.filter(x => x.active !== false).map(x => ({ id: x.id, name: x.name })); }

  function brandInkColor(brand) {
    const luminance = hex => {
      const channels = String(hex).slice(1).match(/.{2}/g).map(pair => parseInt(pair, 16) / 255).map(value => value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4));
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    };
    return luminance(brand.primaryColor) > 0.39 ? '#102018' : '#F8FAFC';
  }
  function traceBrandIconShape(ctx, size, shape) {
    const inset = size * 0.045;
    const side = size - inset * 2;
    ctx.beginPath();
    if (shape === 'circle') ctx.arc(size / 2, size / 2, side / 2, 0, Math.PI * 2);
    else if (shape === 'square') ctx.rect(inset, inset, side, side);
    else if (typeof ctx.roundRect === 'function') ctx.roundRect(inset, inset, side, side, size * 0.22);
    else {
      const radius = size * 0.22;
      ctx.moveTo(inset + radius, inset); ctx.lineTo(inset + side - radius, inset); ctx.quadraticCurveTo(inset + side, inset, inset + side, inset + radius);
      ctx.lineTo(inset + side, inset + side - radius); ctx.quadraticCurveTo(inset + side, inset + side, inset + side - radius, inset + side);
      ctx.lineTo(inset + radius, inset + side); ctx.quadraticCurveTo(inset, inset + side, inset, inset + side - radius);
      ctx.lineTo(inset, inset + radius); ctx.quadraticCurveTo(inset, inset, inset + radius, inset);
    }
    ctx.closePath();
  }
  function createBrandIcon(brand) {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return './icon-512.png';
    const ink = brandInkColor(brand);
    ctx.save();
    traceBrandIconShape(ctx, size, brand.iconShape);
    ctx.clip();
    const gradient = ctx.createLinearGradient(20, 25, 492, 487);
    gradient.addColorStop(0, brand.secondaryColor);
    gradient.addColorStop(1, brand.primaryColor);
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(255,255,255,.09)'; ctx.beginPath(); ctx.arc(390, 105, 185, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineWidth = 15; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (brand.iconSymbol === 'sun') {
      const cx = size / 2; const cy = size * 0.34;
      ctx.beginPath(); ctx.arc(cx, cy, 49, 0, Math.PI * 2); ctx.fill();
      for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 4) {
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(angle) * 72, cy + Math.sin(angle) * 72); ctx.lineTo(cx + Math.cos(angle) * 100, cy + Math.sin(angle) * 100); ctx.stroke();
      }
    } else if (brand.iconSymbol === 'bolt') {
      ctx.beginPath(); ctx.moveTo(290, 85); ctx.lineTo(166, 272); ctx.lineTo(244, 272); ctx.lineTo(213, 399); ctx.lineTo(354, 206); ctx.lineTo(274, 206); ctx.closePath(); ctx.fill();
    } else if (brand.iconSymbol === 'panel') {
      ctx.beginPath(); ctx.moveTo(131, 119); ctx.lineTo(382, 119); ctx.lineTo(344, 282); ctx.lineTo(165, 282); ctx.closePath(); ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill(); ctx.stroke();
      ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(212, 124); ctx.lineTo(197, 278); ctx.moveTo(296, 124); ctx.lineTo(313, 278); ctx.moveTo(145, 198); ctx.lineTo(363, 198); ctx.stroke();
      ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(255, 284); ctx.lineTo(255, 318); ctx.moveTo(201, 322); ctx.lineTo(309, 322); ctx.stroke();
    }
    ctx.shadowColor = 'rgba(0,0,0,.2)'; ctx.shadowBlur = 10; ctx.fillStyle = ink;
    const monogram = brand.monogram || 'GC';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '900 ' + (brand.iconSymbol === 'monogram' ? 186 : 94) + 'px system-ui, sans-serif';
    ctx.fillText(monogram, size / 2, brand.iconSymbol === 'monogram' ? 268 : 426, 360);
    ctx.restore();
    try { return canvas.toDataURL('image/png'); } catch (_) { return './icon-512.png'; }
  }
  function brandIconDataUrl(brand) {
    const signature = [brand.primaryColor, brand.secondaryColor, brand.monogram, brand.iconSymbol, brand.iconShape].join('|');
    if (signature !== brandIconCacheKey) { brandIconCacheKey = signature; brandIconCacheData = createBrandIcon(brand); }
    return brandIconCacheData || './icon-512.png';
  }
  function applyBranding() {
    const brand = normalizeBranding(data.company.branding);
    data.company.branding = brand;
    const root = document.documentElement;
    const rgb = brand.primaryColor.slice(1).match(/.{2}/g).map(value => parseInt(value, 16)).join(' ');
    root.style.setProperty('--brand', brand.primaryColor);
    root.style.setProperty('--brand-secondary', brand.secondaryColor);
    root.style.setProperty('--brand-rgb', rgb);
    root.style.setProperty('--brand-ink', brandInkColor(brand));
    const mark = $('#app-brand-mark');
    const image = $('#app-brand-icon');
    const icon = brandIconDataUrl(brand);
    // Keep the app chrome on the compact generated mark. The complete company
    // logo is reserved for the brand preview and customer-facing documents.
    if (image) image.src = icon;
    if (mark) {
      mark.classList.remove('has-logo');
      mark.dataset.iconShape = brand.iconShape;
      mark.removeAttribute('data-logo-background');
    }
    const brandName = $('#app-brand-name'); if (brandName) brandName.textContent = brand.appName;
    const tagline = $('#app-brand-tagline'); if (tagline) tagline.textContent = brand.tagline;
    const appMeta = $('#app-name-meta'); if (appMeta) appMeta.content = brand.appName;
    const themeMeta = $('meta[name="theme-color"]'); if (themeMeta) themeMeta.content = brand.primaryColor;
    $$('[data-brand-favicon]').forEach(link => { link.href = icon; link.type = 'image/png'; });
  }

  function readBrandingDraft(form) {
    const values = {};
    new FormData(form).forEach((value, key) => { if (typeof value === 'string') values[key] = value.trim(); });
    values.logoData = brandLogoDraft;
    return normalizeBranding(values);
  }
  function updateBrandingPreview() {
    const form = $('#branding-form');
    if (!form) return;
    const brand = readBrandingDraft(form);
    const rgb = brand.primaryColor.slice(1).match(/.{2}/g).map(value => parseInt(value, 16)).join(' ');
    const root = document.documentElement;
    root.style.setProperty('--brand', brand.primaryColor);
    root.style.setProperty('--brand-secondary', brand.secondaryColor);
    root.style.setProperty('--brand-rgb', rgb);
    root.style.setProperty('--brand-ink', brandInkColor(brand));
    $('#brand-preview-name').textContent = brand.appName;
    $('#brand-preview-tagline').textContent = brand.tagline || 'VISTA PREVIA DE MARCA';
    const appBrandName = $('#app-brand-name'); if (appBrandName) appBrandName.textContent = brand.appName;
    const appTagline = $('#app-brand-tagline'); if (appTagline) appTagline.textContent = brand.tagline;
    const previewMark = $('#brand-preview-mark');
    const previewImage = $('#brand-preview-icon');
    if (previewImage) previewImage.src = brandIconDataUrl(brand);
    if (previewMark) {
      previewMark.classList.remove('has-logo');
      previewMark.dataset.iconShape = brand.iconShape;
      previewMark.removeAttribute('data-logo-background');
    }
    const iconPreview = $('#brand-icon-preview');
    if (iconPreview) iconPreview.src = brandIconDataUrl(brand);
    const appIcon = $('#app-brand-icon'); if (appIcon) appIcon.src = brandIconDataUrl(brand);
    const appMark = $('#app-brand-mark');
    if (appMark) {
      appMark.classList.remove('has-logo');
      appMark.dataset.iconShape = brand.iconShape;
      appMark.removeAttribute('data-logo-background');
    }
    const logoPreview = $('#brand-logo-preview');
    if (logoPreview) {
      logoPreview.replaceChildren();
      if (brand.logoData) { const logo = new Image(); logo.src = brand.logoData; logo.alt = 'Vista previa del logo'; logoPreview.appendChild(logo); }
      else { const placeholder = document.createElement('span'); placeholder.textContent = 'Sin logo'; logoPreview.appendChild(placeholder); }
    }
    const primaryLabel = $('#brand-primary') && $('#brand-primary').nextElementSibling;
    const secondaryLabel = $('#brand-secondary') && $('#brand-secondary').nextElementSibling;
    if (primaryLabel) primaryLabel.textContent = brand.primaryColor.toUpperCase();
    if (secondaryLabel) secondaryLabel.textContent = brand.secondaryColor.toUpperCase();
    $$('.brand-palette-option').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.palette === brand.palette)));
  }
  function readImageAsBrandLogo(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\/(png|jpeg|webp)$/i.test(file.type)) return reject(new Error('Elige una imagen PNG, JPG o WebP.'));
      if (file.size > 8 * 1024 * 1024) return reject(new Error('La imagen supera los 8 MB. Reduce su tamaño y vuelve a intentarlo.'));
      const image = new Image();
      const objectUrl = URL.createObjectURL(file);
      image.onload = () => {
        URL.revokeObjectURL(objectUrl);
        const scale = Math.min(1, 640 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext('2d');
        if (!context) return reject(new Error('No se pudo procesar la imagen en este dispositivo.'));
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        let result = canvas.toDataURL('image/webp', 0.86);
        if (!result.startsWith('data:image/webp')) result = canvas.toDataURL('image/png');
        if (result.length > 1200000) {
          const reduced = document.createElement('canvas');
          const fit = 384 / Math.max(canvas.width, canvas.height);
          reduced.width = Math.max(1, Math.round(canvas.width * fit));
          reduced.height = Math.max(1, Math.round(canvas.height * fit));
          const reducedContext = reduced.getContext('2d');
          if (!reducedContext) return reject(new Error('No se pudo reducir la imagen.'));
          reducedContext.drawImage(canvas, 0, 0, reduced.width, reduced.height);
          result = reduced.toDataURL('image/webp', 0.78);
          if (!result.startsWith('data:image/webp')) result = reduced.toDataURL('image/png');
        }
        if (result.length > 1250000) return reject(new Error('El archivo sigue ocupando demasiado. Prueba con un logo más sencillo.'));
        resolve(result);
      };
      image.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error('No se pudo abrir la imagen seleccionada.')); };
      image.src = objectUrl;
    });
  }
  function downloadBrandIcon(brand) {
    const dataUrl = brandIconDataUrl(brand);
    if (!dataUrl.startsWith('data:image/png;base64,')) { toast('No se pudo generar el icono en este dispositivo.', 'bad'); return; }
    const encoded = dataUrl.slice(dataUrl.indexOf(',') + 1);
    if (window.AndroidBridge && typeof window.AndroidBridge.saveFile === 'function') {
      window.AndroidBridge.saveFile(encoded, 'icono-marca.png', 'image/png', String(Date.now()));
    } else if (window.GestionClientesDesktopBridge && typeof window.GestionClientesDesktopBridge.saveFile === 'function') {
      window.GestionClientesDesktopBridge.saveFile('icono-marca.png', 'image/png', encoded).then(saved => toast(saved ? 'Icono PNG guardado.' : 'No se guardó el icono.', saved ? 'good' : 'bad'));
    } else {
      const link = document.createElement('a'); link.href = dataUrl; link.download = 'icono-marca.png'; link.click();
    }
  }
  function renderBrandSettings(nav) {
    const brand = normalizeBranding(data.company.branding);
    brandLogoDraft = brand.logoData;
    const palettes = BRAND_PALETTES.map(item => '<button type="button" class="brand-palette-option" data-action="brand-palette" data-palette="' + item.id + '" aria-pressed="' + (brand.palette === item.id) + '"><span class="brand-palette-swatch" style="--swatch-primary:' + item.primary + ';--swatch-secondary:' + item.secondary + '"></span><span><strong>' + esc(item.name) + '</strong><small>' + esc(item.primary.toUpperCase()) + '</small></span></button>').join('');
    const symbolOptions = BRAND_ICON_SYMBOLS.map(item => '<option value="' + item.id + '"' + (brand.iconSymbol === item.id ? ' selected' : '') + '>' + esc(item.name) + '</option>').join('');
    const shapeOptions = BRAND_ICON_SHAPES.map(item => '<option value="' + item.id + '"' + (brand.iconShape === item.id ? ' selected' : '') + '>' + esc(item.name) + '</option>').join('');
    const logoPreview = brand.logoData ? '<img src="' + brand.logoData + '" alt="Logo actual">' : '<span>Sin logo</span>';
    return header('IDENTIDAD VISUAL', 'Tu marca', 'Personaliza los colores, el nombre y el icono que identifican a tu empresa.') + nav +
      '<form id="branding-form" class="brand-settings-layout"><div class="stack">' +
      '<section class="card brand-settings-card"><div class="card-head"><div><h2>Nombre e identidad</h2><p>Aparecen en la aplicación y en la propuesta que compartes con el cliente.</p></div></div><div class="fields">' +
      settingsField('appName', 'Nombre visible de la app', brand.appName, 'text', 'full', 'Mi empresa') +
      settingsField('tagline', 'Línea descriptiva', brand.tagline, 'text', 'full', 'INSTALACIONES · SERVICIO · ENERGÍA') +
      settingsField('monogram', 'Iniciales del icono', brand.monogram, 'text', '', 'GC') +
      '<div class="field"><label for="brand-symbol">Símbolo del icono</label><select id="brand-symbol" name="iconSymbol">' + symbolOptions + '</select></div>' +
      '<div class="field"><label for="brand-shape">Forma del icono</label><select id="brand-shape" name="iconShape">' + shapeOptions + '</select></div></div></section>' +
      '<section class="card brand-settings-card"><div class="card-head"><div><h2>Paleta de color</h2><p>El color elegido se aplica a los botones, indicadores y detalles de toda la app.</p></div></div><input id="brand-palette-id" name="palette" type="hidden" value="' + esc(brand.palette) + '"><div class="brand-palette-grid">' + palettes + '</div><div class="brand-colors-row"><div class="field"><label for="brand-primary">Color principal</label><div class="brand-color-input"><input id="brand-primary" name="primaryColor" type="color" value="' + esc(brand.primaryColor) + '"><span>' + esc(brand.primaryColor.toUpperCase()) + '</span></div></div><div class="field"><label for="brand-secondary">Color secundario</label><div class="brand-color-input"><input id="brand-secondary" name="secondaryColor" type="color" value="' + esc(brand.secondaryColor) + '"><span>' + esc(brand.secondaryColor.toUpperCase()) + '</span></div></div></div></section>' +
      '<section class="card brand-settings-card"><div class="card-head"><div><h2>Logo de empresa</h2><p>Se adapta automáticamente y se incluye en los documentos imprimibles.</p></div></div><div class="brand-logo-row"><div class="brand-logo-preview" id="brand-logo-preview">' + logoPreview + '</div><div class="brand-logo-actions"><label class="btn" for="brand-logo-file">Subir logo</label><input id="brand-logo-file" type="file" accept="image/png,image/jpeg,image/webp" hidden><button type="button" class="btn btn-quiet" data-action="brand-remove-logo">Quitar logo</button><div class="field"><label for="brand-logo-background">Fondo del logo</label><select id="brand-logo-background" name="logoBackground"><option value="dark"' + (brand.logoBackground === 'dark' ? ' selected' : '') + '>Oscuro</option><option value="light"' + (brand.logoBackground === 'light' ? ' selected' : '') + '>Claro</option><option value="transparent"' + (brand.logoBackground === 'transparent' ? ' selected' : '') + '>Transparente</option></select></div><small class="hint">PNG, JPG o WebP. La imagen se reduce antes de guardarla.</small></div></div></section>' +
      '<div class="head-actions brand-save-actions"><button class="btn btn-primary" type="submit">Guardar identidad</button><button class="btn" type="button" data-action="brand-reset">Descartar cambios</button></div></div>' +
      '<aside class="card brand-preview-card"><p class="eyebrow">VISTA PREVIA</p><div class="brand-preview-lockup"><span class="brand-preview-mark" id="brand-preview-mark"><img id="brand-preview-icon" alt=""></span><span><strong id="brand-preview-name"></strong><small id="brand-preview-tagline"></small></span></div><div class="brand-preview-device"><div class="brand-preview-top"><span>Resumen</span><i></i></div><div class="brand-preview-hero"><small>INSTALACIONES FOTOVOLTAICAS</small><strong>Controla tu empresa<br>con tu identidad</strong><span class="brand-preview-cta">Crear presupuesto</span></div><div class="brand-preview-bars"><i></i><i></i><i></i></div></div><div class="brand-icon-download"><img id="brand-icon-preview" alt="Vista previa del icono generado"><div><strong>Icono de aplicación</strong><small>PNG de 512 × 512 px</small><button class="text-link" type="button" data-action="brand-download-icon">Descargar icono</button></div></div><p class="modal-note">Tu identidad se guarda con los datos de empresa, la copia JSON y la sincronización privada.</p></aside></form>';
  }

  function render() {
    cloudRefreshPending = false;
    applyBranding();
    document.title = (normalizeBranding(data.company.branding).appName || data.company.name || 'Gestión Clientes') + ' · ' + (TITLES[view] || 'Gestión');
    $('#company-name-side').textContent = data.company.name || 'Mi empresa';
    $('#user-name-side').textContent = data.company.owner || 'Tu perfil';
    const initials = (data.company.owner || data.company.name || 'GC').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();
    $('#user-avatar').textContent = initials;
    $('#user-avatar-top').textContent = initials;
    $('#today-label').textContent = new Date().toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
    const overdue = data.tasks.filter(t => isTaskOpen(t) && t.due && t.due < today).length;
    const leadsDue = data.leads.filter(l => l.stage !== 'Ganado' && l.stage !== 'Perdido' && l.nextDate && l.nextDate <= today).length;
    const todayCount = data.tasks.filter(t => isTaskOpen(t) && t.due === today).length + data.events.filter(e => isEventOpen(e) && e.date === today).length + data.leads.filter(l => !['Ganado', 'Perdido'].includes(l.stage) && l.nextDate === today).length;
    const incidentsDue = data.tasks.filter(t => t.category === 'Incidencia' && isTaskOpen(t)).length;
    const visitsDue = data.events.filter(e => isEventOpen(e) && e.kind === 'Visita de obra' && e.date >= today).length;
    $('#tasks-count').textContent = overdue ? String(overdue) : '';
    $('#leads-count').textContent = leadsDue ? String(leadsDue) : '';
    $('#agenda-count').textContent = String(upcomingCount() || '');
    $('#myday-count').textContent = String(todayCount || '');
    const queue = contactQueue();
    $('#cola-count').textContent = String(queue.length || '');
    $('#incidents-count').textContent = String(incidentsDue || '');
    $('#visits-count').textContent = String(visitsDue || '');
    const root = $('#view-root');
    root.innerHTML = view === 'dashboard' ? renderDashboard(queue)
      : view === 'inbox' ? renderInbox()
      : view === 'cola' ? renderContactQueue(queue)
      : view === 'myday' ? renderMyDay()
      : view === 'agenda' ? renderAgenda()
      : view === 'visits' ? renderVisits()
      : view === 'team' ? renderTeam()
      : ['incidents', 'maintenance', 'checklists'].includes(view) ? renderTaskCategory(view)
      : view === 'settings' ? renderSettings()
      : view === 'reports' ? renderReports()
      : view === 'finance' ? renderFinance()
      : view === 'documents' ? renderListView('documents')
      : renderListView(view);
    if (view === 'settings' && settingsTab === 'marca') updateBrandingPreview();
  }

  function header(eyebrow, title, sub, actions) {
    return '<div class="page-head"><div><p class="eyebrow">' + esc(eyebrow) + '</p><h1>' + esc(title) + '</h1>' + (sub ? '<p class="page-sub">' + esc(sub) + '</p>' : '') + '</div><div class="head-actions">' + (actions || '') + '</div></div>';
  }
  function btn(label, action, type, extra) {
    return '<button class="btn ' + (type || '') + '" data-action="' + esc(action) + '"' + (extra || '') + '>' + label + '</button>';
  }
  function newBtn(type, label, attributes) { return btn('<span>＋</span>' + esc(label), 'new', 'btn-primary', ' data-type="' + type + '"' + (attributes || '')); }
  function empty(title, copy, type, label, attributes) {
    return '<div class="empty"><strong>' + esc(title) + '</strong>' + esc(copy) + (type ? newBtn(type, label || 'Crear primero', attributes) : '') + '</div>';
  }
  function card(title, content, sub, action) {
    return '<section class="card"><div class="card-head"><div><h2>' + esc(title) + '</h2>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div>' + (action || '') + '</div>' + content + '</section>';
  }
  function row(title, sub, status, end, actionType, actionId, kind) {
    return '<div class="row-item" data-action="detail" data-type="' + esc(kind || '') + '" data-id="' + esc(actionId || '') + '"><div class="row-main"><div class="row-title">' + esc(title) + (status ? badge(status) : '') + '</div><div class="row-sub">' + esc(sub || '') + '</div></div><div class="row-end">' + (end || '') + '</div></div>';
  }
  function amountEnd(value, date) { return '<div><div class="row-amount">' + esc(money(value)) + '</div><div class="row-date">' + esc(date || '') + '</div></div>'; }

  const INBOX_KEY = 'gestion_clientes_inbox_v1';
  TITLES.inbox = 'Bandeja';
  function migrateInbox() {
    try {
      const pending = localStorage.getItem(INBOX_KEY);
      if (!pending) return;
      const legacy = JSON.parse(pending);
      if (!Array.isArray(legacy)) throw new Error('Formato de bandeja inválido');
      const known = new Set(data.inbox.map(entry => entry.id));
      const entries = CORE.migrateInboxEntries(legacy).filter(entry => !known.has(entry.id));
      if (entries.length && !commitChange(() => { data.inbox.push(...entries); })) return;
      localStorage.removeItem(INBOX_KEY);
      mirrorBridgeStorage();
    } catch (_) { toast('No se pudo importar la bandeja anterior. Se conserva la copia local.', 'bad'); }
  }

  function readInbox() {
    const groups = new Map();
    for (const entry of data.inbox) {
      if (!['lead', 'client'].includes(entry.type) || !entry.contactId) continue;
      const id = entry.type + ':' + entry.contactId;
      if (!groups.has(id)) groups.set(id, { id, type: entry.type, contactId: entry.contactId, messages: [] });
      if (typeof entry.text === 'string' && entry.text) groups.get(id).messages.push(entry);
    }
    return Array.from(groups.values(), thread => {
      thread.messages.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || a.id.localeCompare(b.id));
      return thread;
    });
  }

  function renderInbox() {
    const heading = '<div class="page-head"><div><h1>Bandeja</h1><p class="page-sub">Guarda borradores y mensajes manuales. Se sincronizan al usar la misma cuenta en el PC y el móvil.</p></div><div class="head-actions">' + (cloudUser ? btn('Sincronizar ahora', 'cloud-sync', 'btn-sm') : '') + assistantButton('inbox', '', 'Redactar con IA local') + '</div></div>';
    let threads;
    try { threads = readInbox(); }
    catch (_) { return heading + card('Bandeja no disponible', '<p>Revisa el almacenamiento de este dispositivo.</p>'); }
    const contacts = [['lead', data.leads], ['client', data.clients]].flatMap(([type, rows]) => rows.map(row =>
      '<option value="' + esc(type + ':' + row.id) + '">' + (type === 'lead' ? 'Lead · ' : 'Cliente · ') + esc(row.name || row.company || '') + '</option>')).join('');
    const create = '<form id="inbox-create"><div class="field"><label for="inbox-contact">Vincular ficha</label><select id="inbox-contact" name="contact" required><option value="">Selecciona lead o cliente</option>' + contacts + '</select></div><button class="btn btn-primary" type="submit">Crear conversación</button></form>';
    const rows = threads.map(thread => {
      const lead = thread.type === 'lead' ? data.leads.find(row => row.id === thread.contactId) : null;
      const clientId = thread.type === 'client' ? thread.contactId : lead && lead.clientId;
      const client = data.clients.find(row => row.id === clientId);
      const contact = client || lead;
      const messages = thread.messages.map(message => {
        const url = message.draft && contact && whatsappUrl(contact.phone, message.text);
        return '<div class="inbox-message"><strong>' + (message.draft ? 'Borrador' : 'Mensaje recibido · registro manual') + '</strong><p>' + esc(message.text) + '</p>' +
          (url ? '<a class="btn btn-sm" href="' + esc(url) + '" target="_blank" rel="noopener">Revisar en WhatsApp</a>' : '') + '</div>';
      }).join('');
      const link = contact ? btn('Abrir ficha', 'detail', 'btn-sm', ' data-type="' + (client ? 'client' : 'lead') + '" data-id="' + esc(contact.id) + '"') : '<span class="muted">Ficha no disponible</span>';
      const form = '<form class="inbox-message-form" data-thread-id="' + esc(thread.id) + '"><div class="field"><label>Tipo<select name="direction"><option value="incoming">Mensaje recibido</option><option value="draft">Borrador de respuesta</option></select></label></div><div class="field"><label>Texto<textarea name="text" required maxlength="4000" rows="3"></textarea></label></div><button type="submit" class="btn btn-sm">Guardar en bandeja</button></form>';
      return card(contact && (contact.name || contact.company) || 'Conversación', '<div class="inbox-history">' + messages + '</div>' + form, 'WhatsApp', link);
    }).join('');
    return heading + card('Nueva conversación manual', create) + rows;
  }

  function saveInboxForm(form) {
    const fields = new FormData(form);
    const threads = readInbox();
    let entry;
    if (form.id === 'inbox-create') {
      const [type, ...parts] = String(fields.get('contact') || '').split(':');
      const contactId = parts.join(':');
      const contacts = type === 'lead' ? data.leads : type === 'client' ? data.clients : [];
      if (!contacts.some(record => record.id === contactId)) return toast('Selecciona una ficha válida.', 'bad');
      if (threads.some(row => row.type === type && row.contactId === contactId)) return toast('Ya existe una conversación para esta ficha.', 'bad');
      entry = { type, contactId };
    } else {
      const thread = threads.find(row => row.id === form.dataset.threadId);
      const content = String(fields.get('text') || '').trim();
      if (!thread || !content || content.length > 4000) return toast('Introduce un mensaje válido.', 'bad');
      entry = { type: thread.type, contactId: thread.contactId, text: content, draft: fields.get('direction') === 'draft' };
    }
    const timestamp = nowIso();
    if (commitChange(() => { data.inbox.push({ ...entry, id: uid(), createdAt: timestamp, updatedAt: timestamp }); })) render();
  }

  function renderDashboard(queue = contactQueue()) {
    const activeWorks = data.works.filter(w => w.status === 'En curso').length;
    const openLeads = data.leads.filter(l => !['Ganado', 'Perdido'].includes(l.stage));
    const weighted = openLeads.reduce((sum, l) => sum + num(l.value) * (Number(l.probability || defaultProbability(l.stage)) / 100), 0);
    const outstandingTotal = data.invoices.reduce((s, i) => s + outstanding(i), 0);
    const dueTasks = data.tasks.filter(t => isTaskOpen(t) && t.due).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 5);
    const workRows = data.works.filter(w => !['Terminada', 'Entregada', 'Cancelada'].includes(w.status)).sort((a, b) => (a.end || '9999').localeCompare(b.end || '9999')).slice(0, 4);
    const onboarding = CORE.onboardingChecklist(data.company, data.leads, data.clients, data.works);
    const nextSetupStep = onboarding.nextStep;
    const setupCopy = {
      company: ['Completa los datos de tu empresa', 'Añade la información de empresa para personalizar presupuestos y facturas.'],
      contact: ['Empieza con un contacto', 'Registra un lead o cliente para organizar sus obras, visitas y presupuestos.'],
      work: ['Organiza tu primera obra', 'Crea una obra para planificar sus tareas, visitas y fechas de ejecución.']
    };
    const setupActions = nextSetupStep === 'company'
      ? btn('Configurar empresa', 'settings-tab', 'btn-primary', ' data-tab="empresa"')
      : nextSetupStep === 'contact'
        ? newBtn('lead', 'Crear lead') + btn('＋ Nuevo cliente', 'new', '', ' data-type="client"')
        : nextSetupStep === 'work' ? newBtn('work', 'Crear obra') : '';
    const setup = nextSetupStep ? '<section class="setup-card" aria-label="Puesta en marcha"><div class="setup-copy"><p class="eyebrow">INICIO RÁPIDO · ' + onboarding.completed + ' DE ' + onboarding.total + ' PASOS</p><h2>' + esc(setupCopy[nextSetupStep][0]) + '</h2><p>' + esc(setupCopy[nextSetupStep][1]) + '</p></div><div class="setup-steps" role="list">' + onboarding.steps.map((step, index) => '<span class="setup-step" role="listitem" data-state="' + (step.complete ? 'complete' : step.id === nextSetupStep ? 'next' : 'pending') + '"><span class="setup-step-mark" aria-hidden="true">' + (step.complete ? '✓' : String(index + 1)) + '</span>' + esc(step.label) + '</span>').join('') + '</div><div class="setup-actions">' + setupActions + '</div></section>' : '';
    const attn = renderAttention();
    const hr = new Date().getHours(); const greet = hr < 13 ? 'Buenos días' : hr < 21 ? 'Buenas tardes' : 'Buenas noches';
    const who = (data.company.owner || '').trim().split(/\s+/)[0] || data.company.name || '';
    const overdueN = data.tasks.filter(t => isTaskOpen(t) && t.due && t.due < today).length;
    const hero = '<section class="cmd-hero"><div class="cmd-copy"><p class="eyebrow">' + esc(new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })) + '</p><h1>' + greet + (who ? ', <span>' + esc(who) + '</span>' : '') + '</h1><p class="cmd-lead">' + (queue.length ? '<b>' + queue.length + '</b> ' + (queue.length === 1 ? 'contacto espera' : 'contactos esperan') + ' tu llamada' : 'No tienes contactos pendientes') + (overdueN ? ' · <b class="bad">' + overdueN + '</b> tareas vencidas' : '') + '.</p><div class="cmd-actions"><button class="btn btn-primary" data-view="cola">Contactar hoy</button>' + newBtn('lead', 'Nuevo lead') + newBtn('client', 'Nuevo cliente') + newBtn('quote', 'Nuevo presupuesto') + btn('Nueva tarea', 'new', '', ' data-type="task"') + btn('Nueva obra', 'new', '', ' data-type="work"') + '</div></div><div class="cmd-sun">' + cqArc(queue, true) + '<span>' + queue.length + ' en cola</span></div></section>';
    const kp = (label, val, sub, tone) => '<div class="cmd-kpi ' + tone + '"><span>' + esc(label) + '</span><strong>' + esc(String(val)) + '</strong><small>' + esc(sub) + '</small></div>';
    const kpis = '<div class="cmd-kpis">' + kp('Valor ponderado', money(weighted), openLeads.length + ' oportunidades abiertas', 'sun') + kp('Obras activas', activeWorks, data.works.length + ' registradas', 'sea') + kp('Pendiente de cobro', money(outstandingTotal), data.invoices.filter(i => outstanding(i) > 0).length + ' facturas abiertas', 'coral') + kp('Tareas abiertas', data.tasks.filter(t => isTaskOpen(t)).length, overdueN + ' vencidas', 'violet') + '</div>';
    const stageSum = (st) => data.leads.filter(l => l.stage === st).reduce((a, l) => a + num(l.value), 0);
    const maxSum = Math.max(1, ...STATUS.lead.slice(0, 5).map(stageSum));
    const funnel = '<div class="cmd-funnel">' + STATUS.lead.slice(0, 5).map((st, k) => { const n = data.leads.filter(l => l.stage === st).length; return '<div class="cmd-fn"><div class="cmd-fn-top"><span>' + esc(st) + '</span><b>' + n + '</b></div><div class="cmd-fn-bar"><i class="s' + k + '" style="width:' + Math.max(n ? 6 : 0, Math.round(stageSum(st) / maxSum * 100)) + '%"></i></div><small>' + esc(money(stageSum(st))) + '</small></div>'; }).join('') + '</div>';
    const queueMini = queue.length ? '<div class="cmd-mini">' + queue.slice(0, 3).map(entry =>
      '<div class="cmd-q ' + cqHeat(entry) + '" data-contact-group><div><strong>' +
      esc(entry.lead.name || entry.lead.company) + '</strong><small>' +
      esc(entry.lead.stage + ' · ' + cqReason(entry)) + '</small></div>' +
      contactActions('lead', entry.lead, entry.idle, false) + '</div>').join('') +
      '</div>' : '<p class="muted">Sin contactos pendientes.</p>';
    const works3 = workRows.slice(0, 4).map(w => '<button class="cmd-w" data-action="detail" data-type="work" data-id="' + esc(w.id) + '"><div class="cmd-w-top"><strong>' + esc(w.name) + '</strong><span>' + (num(w.progress) || 0) + '%</span></div><div class="cmd-fn-bar"><i class="s1" style="width:' + (num(w.progress) || 0) + '%"></i></div><small>' + esc(w.status + (w.end ? ' · entrega ' + dateFmt(w.end) : '')) + '</small></button>').join('') || '<p class="muted">Aún no hay obras en marcha.</p>';
    const inv3 = data.invoices.filter(i => outstanding(i) > 0).sort((a, b) => (a.due || '9').localeCompare(b.due || '9')).slice(0, 3).map(i => '<button class="cmd-inv ' + (i.due && i.due < today ? 'late' : '') + '" data-action="detail" data-type="invoice" data-id="' + esc(i.id) + '"><span>' + esc(i.title || i.number) + '<small>' + (i.due ? (i.due < today ? 'vencida ' : 'vence ') + esc(dateFmt(i.due)) : 'sin fecha') + '</small></span><b>' + esc(money(outstanding(i))) + '</b></button>').join('') || '<p class="muted">No hay cobros pendientes.</p>';
    const tasksContent = dueTasks.length ? '<div class="list">' + dueTasks.map(t => row(t.title, (workName(t.workId) || selected(data.clients, t.clientId) || 'Sin obra asignada') + ' · vence ' + dateFmt(t.due), t.status, '<span class="row-date">' + esc(dateFmt(t.due, { day: '2-digit', month: 'short' })) + '</span>', '', t.id, 'task')).join('') + '</div>' : empty('Sin tareas próximas', 'Crea tareas y asígnalas a una obra para tenerlas a mano.', 'task', 'Crear tarea');
    const cdates = {};
    const seen = new Set();
    for (const record of [...data.leads, ...data.clients, ...data.works]) {
      for (const activity of record.activityLog || []) {
        if (!activity.id || !activity.date || activity.kind === 'Nota' || seen.has(activity.id)) continue;
        seen.add(activity.id);
        cdates[activity.date] = (cdates[activity.date] || 0) + 1;
      }
    }
    const dayN = (n) => { const d = new Date(today + 'T12:00:00'); d.setDate(d.getDate() - n); return dateKey(d); };
    const series = Array.from({ length: 14 }, (_, k) => ({ d: dayN(13 - k), n: cdates[dayN(13 - k)] || 0 }));
    const wk1 = series.slice(7).reduce((t, x) => t + x.n, 0), wk0 = series.slice(0, 7).reduce((t, x) => t + x.n, 0);
    let streak = 0; for (let k = cdates[today] ? 0 : 1; cdates[dayN(k)]; k++) streak++;
    const smax = Math.max(1, ...series.map(x => x.n));
    const diff = wk1 - wk0;
    const rhythm = '<div class="cmd-rh"><div class="cmd-rh-stats"><div><strong>' + wk1 + '</strong><span>contactos esta semana</span></div><div><strong class="' + (diff >= 0 ? 'up' : 'down') + '">' + (diff >= 0 ? '+' : '') + diff + '</strong><span>frente a la semana anterior</span></div><div><strong class="sunc">' + streak + '</strong><span>' + (streak === 1 ? 'día seguido' : 'días seguidos') + ' contactando</span></div></div><div class="cmd-bars" role="img" aria-label="Contactos registrados en los últimos 14 días">' + series.map(x => '<i class="' + (x.d === today ? 'now' : '') + '" style="height:' + Math.max(6, Math.round(x.n / smax * 100)) + '%" title="' + esc(dateFmt(x.d) + ': ' + x.n) + '"></i>').join('') + '</div></div>';
    const activityCard = renderRecentActivity();
    return setup + hero + kpis + '<div class="cmd-grid"><div class="cmd-a">' + card('Contactar hoy', queueMini, 'Los más urgentes de tu cola', '<button class="text-link" data-view="cola">Ver todos →</button>') + '</div><div class="cmd-b">' + card('Embudo comercial', funnel, 'Valor por etapa', '<button class="text-link" data-view="leads">Abrir CRM →</button>') + '</div><div class="cmd-c">' + attn + '</div><div class="cmd-d">' + card('Obras en marcha', '<div class="cmd-ws">' + works3 + '</div>', 'Por fecha de entrega', '<button class="text-link" data-view="works">Ver obras →</button>') + '</div><div class="cmd-e">' + card('Cobros pendientes', '<div class="cmd-invs">' + inv3 + '</div>', 'Facturas abiertas', '<button class="text-link" data-view="finance">Facturas →</button>') + '</div><div class="cmd-f">' + card('Tareas por vencer', tasksContent, 'Próximas fechas', '<button class="text-link" data-view="tasks">Tareas →</button>') + '</div><div class="cmd-g">' + activityCard + '</div><div class="cmd-h">' + card('Ritmo de contacto', rhythm, 'Últimos 14 días', '<button class="text-link" data-view="cola">Contactar →</button>') + '</div></div>';
  }

  function renderAttention() {
    const tasks = data.tasks.filter(t => isTaskOpen(t) && t.due && t.due <= today).map(t => ({ type: 'task', id: t.id, rank: t.due, title: t.title, detail: (t.due < today ? 'Tarea vencida' : 'Tarea para hoy') + ' · ' + (workName(t.workId) || selected(data.clients, t.clientId) || 'Sin obra') }));
    const leads = data.leads.filter(l => !['Ganado', 'Perdido'].includes(l.stage) && l.nextDate && l.nextDate <= today).map(l => ({ type: 'lead', id: l.id, rank: l.nextDate, title: l.name || l.company || 'Seguimiento comercial', detail: (l.nextDate < today ? 'Seguimiento atrasado' : 'Seguimiento para hoy') + (l.company && l.name ? ' · ' + l.company : '') }));
    const staleCutoff = dateKey(new Date(Date.now() - 7 * 86400000));
    const staleLeads = data.leads.filter(l => !['Ganado', 'Perdido'].includes(l.stage) && !l.nextDate && String(l.updatedAt || l.createdAt || '').slice(0, 10) <= staleCutoff).map(l => ({ type: 'lead', id: l.id, rank: String(l.updatedAt || l.createdAt || '').slice(0, 10), title: l.name || l.company || 'Oportunidad sin seguimiento', detail: 'Lead sin próximo paso' + (l.island ? ' · ' + l.island : '') }));
    const urgentIncidents = data.tasks.filter(t => t.category === 'Incidencia' && isTaskOpen(t) && t.priority === 'Alta').map(t => ({ type: 'task', id: t.id, rank: t.due && t.due < today ? t.due : today, title: t.title || 'Incidencia urgente', detail: 'Incidencia de prioridad alta' + (t.due ? ' · vence ' + dateFmt(t.due) : '') }));
    const events = data.events.filter(e => isEventOpen(e) && e.date === today).map(e => ({ type: 'event', id: e.id, rank: e.date + (e.time || ''), title: e.title || 'Cita de hoy', detail: [e.time, e.kind, workName(e.workId) || selected(data.clients, e.clientId), e.island].filter(Boolean).join(' · ') }));
    const invoices = data.invoices.filter(i => outstanding(i) > 0 && i.due && i.due < today).map(i => ({ type: 'invoice', id: i.id, rank: i.due, title: i.title || 'Factura ' + i.number, detail: 'Factura vencida · ' + money(outstanding(i)) + ' pendiente' }));
    const dueWorks = data.works.filter(w => !['Terminada', 'Entregada', 'Cancelada'].includes(w.status) && w.end && w.end >= today && w.end <= dateKey(new Date(Date.now() + 7 * 86400000))).map(w => ({ type: 'work', id: w.id, rank: w.end, title: w.name, detail: 'Fecha de entrega · ' + dateFmt(w.end) }));
    const items = urgentIncidents.concat(tasks, leads, staleLeads, events, invoices, dueWorks).sort((a, b) => a.rank.localeCompare(b.rank)).slice(0, 6);
    const body = items.length ? '<div class="attention-list">' + items.map((x, i) => '<button class="attention-item" data-action="detail" data-type="' + esc(x.type) + '" data-id="' + esc(x.id) + '"><span class="attention-index">' + String(i + 1).padStart(2, '0') + '</span><span class="attention-copy"><strong>' + esc(x.title) + '</strong><small>' + esc(x.detail) + '</small></span><span class="attention-arrow">↗</span></button>').join('') + '</div>' : '<div class="attention-clear"><span class="attention-check">✓</span><div><strong>Todo al día</strong><p>No hay tareas vencidas, seguimientos atrasados ni entregas próximas.</p></div><button type="button" class="text-link" data-view="myday">Ver mi día →</button></div>';
    return card('Lo que pide atención hoy', body, items.length ? items.length + ' asuntos necesitan seguimiento' : 'Sin alertas pendientes', '<button class="text-link" data-view="myday">Abrir mi día →</button>');
  }

  function renderRecentActivity() {
    const sources = [
      ['lead', 'leads', 'Lead'], ['client', 'clients', 'Cliente'], ['work', 'works', 'Obra'], ['task', 'tasks', 'Tarea'],
      ['quote', 'quotes', 'Presupuesto'], ['invoice', 'invoices', 'Factura'], ['event', 'events', 'Cita']
    ];
    const records = sources.flatMap(([type, collection, label]) => data[collection].map(item => ({ type, label, item, stamp: item.updatedAt || item.createdAt || item.date || '' })))
      .filter(x => x.stamp).sort((a, b) => String(b.stamp).localeCompare(String(a.stamp))).slice(0, 5);
    const content = records.length ? '<div class="activity-list">' + records.map(x => {
      const title = x.item.title || x.item.name || x.item.company || x.item.number || x.label;
      const state = x.item.stage || x.item.status || x.item.kind || 'Actualizado';
      return '<button class="activity-item" data-action="detail" data-type="' + x.type + '" data-id="' + esc(x.item.id) + '"><span class="activity-mark">' + esc(x.label.slice(0, 1)) + '</span><span class="activity-copy"><strong>' + esc(title) + '</strong><small>' + esc(x.label + ' · ' + state) + '</small></span><time>' + esc(dateFmt(x.stamp, { day: '2-digit', month: 'short' })) + '</time></button>';
    }).join('') + '</div>' : '<div class="activity-empty"><strong>Tu actividad aparecerá aquí</strong><p>Al crear o actualizar leads, clientes, obras y presupuestos podrás seguir los últimos movimientos.</p></div>';
    return card('Actividad reciente', content, 'Últimos registros actualizados', '<button class="text-link" data-view="reports">Ver informes →</button>');
  }

  // ── Contactar hoy: cola priorizada, plantillas y registro al contactar ──
  function cqDays(date) {
    const start = Date.parse(String(date || '').slice(0, 10) + 'T00:00:00Z');
    return Number.isFinite(start) ? Math.max(0, (Date.parse(today + 'T00:00:00Z') - start) / 86400000) : null;
  }

  function cqLastContact(type, record) {
    return activitiesFor(type, record).find(activity => activity.kind !== 'Nota') || null;
  }

  function cqTemplate(lead, idle) {
    const first = String(lead.name || lead.company || '').trim().split(/\s+/)[0] || '';
    const me = (data.company.owner || '').trim().split(/\s+/)[0] || 'tu equipo';
    const firm = data.company.name || '';
    const hi = 'Hola' + (first ? ' ' + first : '') + ', soy ' + me + (firm ? ' de ' + firm : '') + '. ';
    if (lead.stage === 'Nuevo') return hi + 'Gracias por escribirnos. ¿Te va bien que te llame hoy para entender qué necesitas y ver si podemos pasar a verlo?';
    if (lead.stage === 'Contactado') return hi + 'Te escribo para retomar lo que hablamos. ¿Tienes un momento esta semana para concretar la visita?';
    if (lead.stage === 'Cualificado') return hi + 'Ya tengo lo necesario para prepararte la propuesta. ¿Quieres que te la envíe hoy o prefieres que antes lo veamos por teléfono?';
    if (lead.stage === 'Propuesta enviada') return hi + (idle > 10 ? 'Han pasado unos días desde la propuesta y no quiero que se te quede sin respuesta. ¿Pudiste revisarla? Si algo no te encaja, lo ajustamos.' : '¿Pudiste revisar la propuesta que te envié? Cualquier duda, te la explico en cinco minutos.');
    return hi + 'Quería saber cómo vas con esto. ¿Hablamos?';
  }
  function contactQueue() {
    const out = [];
    data.leads.forEach(l => {
      if (['Ganado', 'Perdido'].includes(l.stage) || (l.nextDate && l.nextDate > today)) return;
      const last = cqLastContact('lead', l);
      const idle = cqDays([last?.date, l.lastFollowupAt, l.createdAt].filter(Boolean).sort().at(-1)?.slice(0, 10)); const late = l.nextDate && l.nextDate <= today ? cqDays(l.nextDate) : null;
      if (late === null && (idle === null || idle < 7)) return;
      const score = (late !== null ? 40 + late * 3 : 0) + Math.min(idle || 0, 30) + Math.min((Number(l.value) || 0) / 1000, 30) + (l.stage === 'Propuesta enviada' ? 25 : l.stage === 'Nuevo' ? 20 : 0);
      out.push({ lead: l, idle, late, last, score });
    });
    return out.sort((a, b) => b.score - a.score);
  }
  const cqHeat = (q) => (q.late !== null && q.late > 2) || (q.idle || 0) > 14 ? 'hot' : ((q.late || 0) > 0 || (q.idle || 0) > 9) ? 'warm' : 'cool';
  function cqArc(queue, showEmptyMarkers = false) {
    const tones = queue.slice(0, 12).map(cqHeat);
    const decorative = showEmptyMarkers && tones.length === 0;
    const markers = decorative ? ['hot', 'hot', 'warm', 'cool', 'cool'] : tones;
    const dots = markers.map((tone, index) => {
      const angle = Math.PI * (1 - (index + 1) / (markers.length + 1));
      const x = (120 + 100 * Math.cos(angle)).toFixed(1);
      const y = (120 - 100 * Math.sin(angle)).toFixed(1);
      return '<circle class="cq-dot ' + tone + (decorative ? ' cq-dot-empty' : '') + '" cx="' + x + '" cy="' + y + '" r="5.5"/>';
    }).join('');
    return '<svg class="cq-arc" viewBox="0 0 240 132" aria-hidden="true"><path class="cq-arc-track" d="M20 120A100 100 0 0 1 220 120"/><line class="cq-horizon" x1="4" y1="120" x2="236" y2="120"/>' + dots + '</svg>';
  }
  function cqReason(entry) {
    if (entry.late === 0) return 'Seguimiento para hoy';
    if (entry.late > 0) return 'Seguimiento atrasado ' + entry.late + ' d';
    return 'Sin contacto desde hace ' + entry.idle + ' días';
  }

  function contactActions(type, record, idle, editable) {
    const digits = phoneDigits(record.phone);
    if (digits.length < 10 || digits.length > 15) return '<span class="muted small">Sin teléfono válido</span>';
    const attributes = ' data-action="queue-contact" data-type="' + type + '" data-id="' + esc(record.id) + '"';
    const draft = cqTemplate(record, idle || 0);
    const message = '<textarea aria-label="Mensaje sugerido" rows="4" data-contact-message' +
      (editable ? '' : ' hidden') + '>' + esc(draft) + '</textarea>';
    return (editable ? '<details class="cq-msg"><summary>Mensaje sugerido</summary>' + message + '</details>' : message) +
      '<a class="btn btn-primary btn-sm" href="tel:+' + digits + '"' + attributes + ' data-kind="Llamada">Llamar</a>' +
      (whatsappUrl(record.phone, '') ? '<a class="btn btn-sm" href="' + esc(whatsappUrl(record.phone, draft)) +
        '" target="_blank" rel="noopener"' + attributes + ' data-kind="WhatsApp">WhatsApp</a>' : '');
  }

  function renderContactQueue(queue) {
    const counts = { hot: 0, warm: 0, cool: 0 };
    for (const entry of queue) counts[cqHeat(entry)]++;
    const stats = ['Urgentes', 'Enfriándose', 'Al día'].map((label, index) => {
      const tone = ['hot', 'warm', 'cool'][index];
      return '<div><b class="' + tone + '">' + counts[tone] + '</b><span>' + label + '</span></div>';
    }).join('');
    const hero = '<section class="cq-hero">' + cqArc(queue) + '<div class="cq-hero-copy"><strong class="cq-big">' +
      queue.length + '</strong><span>' + (queue.length === 1 ? 'persona espera tu contacto' : 'personas esperan tu contacto') +
      '</span></div><div class="cq-stats">' + stats + '</div></section>';
    const cards = queue.map(entry => {
      const { lead, last, idle } = entry;
      const detail = [lead.company && lead.name ? lead.company : '', lead.island, lead.stage, lead.temperature].filter(Boolean).join(' · ');
      return '<article class="cq-card ' + cqHeat(entry) + '" data-contact-group><header><div><h2>' + esc(lead.name || lead.company) +
        '</h2><p>' + esc(detail) + '</p></div><span class="cq-value">' + esc(money(lead.value)) + '</span></header>' +
        '<p class="cq-why">' + esc(cqReason(entry)) + '</p>' +
        (last ? '<p class="cq-last"><b>' + esc(last.kind + ' · ' + dateFmt(last.date)) + '</b> ' + esc(String(last.summary || '').slice(0, 140)) +
        '</p>' : '<p class="cq-last">Todavía no hay contactos registrados.</p>') +
        '<div class="cq-actions">' + contactActions('lead', lead, idle, true) +
        '<button class="btn btn-sm" type="button" data-action="contact-snooze" data-id="' + esc(lead.id) + '">Posponer 2 días</button>' +
        '<button class="btn btn-sm" type="button" data-action="detail" data-type="lead" data-id="' + esc(lead.id) + '">Ficha</button></div></article>';
    }).join('');
    return header('Contacto', 'Contactar hoy') + hero + (cards ? '<div class="cq-list">' + cards + '</div>' :
      empty('Sin contactos pendientes', 'Los seguimientos para hoy aparecerán aquí.', 'lead', 'Añadir lead'));
  }

  let callQueueIndex = 0;

  function renderCallQueue(leads) {
    if (!leads.length) return card('Modo llamadas', '<p class="muted">Sin seguimientos programados para esta fecha.</p>');
    callQueueIndex = Math.max(0, Math.min(callQueueIndex, leads.length - 1));
    const lead = leads[callQueueIndex];
    const latest = activitiesFor('lead', lead).find(activity => activity.kind !== 'Nota');
    const who = lead.name || lead.company || 'Lead';
    const digits = phoneDigits(lead.phone);
    const phone = digits.length >= 10 && digits.length <= 15 ? '+' + digits : '';
    const contactAction = (kind, link) => '<a class="btn btn-sm" href="' + esc(link) + '"' +
      (kind === 'WhatsApp' ? ' target="_blank" rel="noopener"' : '') +
      ' data-action="queue-contact" data-id="' + esc(lead.id) + '" data-kind="' + kind + '">' + kind + '</a>';
    const buttons = phone ? contactAction('Llamar', 'tel:' + phone) + (whatsappUrl(phone, '') ? contactAction('WhatsApp', whatsappUrl(phone, '')) : '') : '';
    const navigation = '<div class="view-switch" aria-label="Seleccionar contacto"><button type="button" data-action="queue-step" data-delta="-1"' +
      (callQueueIndex === 0 ? ' disabled' : '') + '>Anterior</button><button type="button" data-action="queue-step" data-delta="1"' +
      (callQueueIndex === leads.length - 1 ? ' disabled' : '') + '>Siguiente</button></div>';
    return card('Modo llamadas', '<div class="context-panel"><div class="context-panel-head"><div><h3>' + esc(who) + '</h3><p>' +
      esc([lead.stage, lead.temperature, money(lead.value)].filter(Boolean).join(' · ')) + '</p></div>' +
      navigation + '</div><p>' + (latest ? 'Último contacto el ' + esc(dateFmt(latest.date)) + ' · ' + esc(latest.kind) : 'Sin contactos registrados') +
      '</p>' + (latest?.summary ? '<p>' + esc(latest.summary) + '</p>' : '') +
      (lead.contactHours ? '<p>Horario preferido · ' + esc(lead.contactHours) + '</p>' : '') +
      (lead.pinnedNote ? '<p><strong>Nota fijada</strong> · ' + esc(lead.pinnedNote) + '</p>' : '') +
      '<div class="quick-actions">' + buttons + '<button type="button" class="btn btn-sm" data-action="detail" data-type="lead" data-id="' +
      esc(lead.id) + '">Abrir ficha</button></div></div>', (callQueueIndex + 1) + ' de ' + leads.length);
  }

  function renderMyDay() {
    const day = myDayDate || today;
    const dayEnd = dateKey(new Date(new Date(day + 'T12:00:00').getTime() + 7 * 86400000));
    const tasks = data.tasks.filter(t => isTaskOpen(t) && t.due && t.due <= day).sort((a, b) => a.due.localeCompare(b.due));
    const events = data.events.filter(e => isEventOpen(e) && e.date === day).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
    const leads = data.leads.filter(l => !['Ganado', 'Perdido'].includes(l.stage) && l.nextDate && l.nextDate <= day).sort((a, b) => a.nextDate.localeCompare(b.nextDate));
    const upcoming = data.tasks.filter(t => isTaskOpen(t) && t.due > day && t.due <= dayEnd).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 6);
    const items = tasks.map(t => ({ type: 'task', id: t.id, time: t.due, when: dateFmt(t.due), title: t.title, detail: (t.due < day ? 'Vencida' : 'Para esta fecha') + ' · ' + (workName(t.workId) || selected(data.clients, t.clientId) || 'Sin obra asignada'), status: t.status }))
      .concat(events.map(e => ({ type: 'event', id: e.id, time: e.date + (e.time || '23:59'), when: e.time || 'Todo el día', title: e.title, detail: [e.kind, workName(e.workId) || selected(data.clients, e.clientId), e.island].filter(Boolean).join(' · '), status: e.kind || 'Cita', action: workflowButton('event', e) })))
      .concat(leads.map(l => ({ type: 'lead', id: l.id, time: l.nextDate, when: dateFmt(l.nextDate), title: l.name || l.company || 'Seguimiento comercial', detail: 'Seguimiento ' + (l.nextDate < day ? 'atrasado' : 'pendiente') + (l.company && l.name ? ' · ' + l.company : '') + (l.island ? ' · ' + l.island : ''), status: l.stage, action: workflowButton('lead', l) })))
      .sort((a, b) => String(a.time).localeCompare(String(b.time)));
    const postpone = id => '<button type="button" class="btn btn-sm" data-action="postpone-task" data-id="' + esc(id) + '">Aplazar un día</button>';
    const todayContent = items.length ? '<div class="list">' + items.map(x => row(x.title, x.detail, x.status, '<span class="row-date">' + esc(x.when) + '</span>' + (x.type === 'task' ? taskStatusButton(x.id, x.status) + postpone(x.id) : x.action || ''), '', x.id, x.type)).join('') + '</div>' : '<div class="day-clear"><strong>Sin asuntos para esta fecha</strong><p>Elige otro día o programa una tarea, visita o seguimiento.</p>' + newBtn('task', 'Crear tarea') + '</div>';
    const upcomingContent = upcoming.length ? '<div class="list">' + upcoming.map(t => row(t.title, workName(t.workId) || selected(data.clients, t.clientId) || 'Sin obra asignada', t.status, '<span class="row-date">' + esc(dateFmt(t.due)) + '</span>' + taskStatusButton(t.id, t.status), '', t.id, 'task')).join('') + '</div>' : '<div class="activity-empty"><strong>Sin tareas para los próximos siete días</strong><p>Cuando añadas fechas límite, las verás aquí.</p></div>';
    const completed = [['task', data.tasks.filter(t => t.status === 'Hecha')], ['event', data.events.filter(e => e.status === 'Realizada')]]
      .flatMap(([type, records]) => records.filter(record => (record.completedAt ? dateKey(new Date(record.completedAt)) : record.date || record.due) === day)
        .map(record => row(record.title, type === 'event' ? 'Cita' : 'Tarea', record.status,
          type === 'event' ? workflowButton(type, record) : taskStatusButton(record.id, record.status), '', record.id, type)));
    const completedCard = completed.length ? card('Completadas', '<div class="list">' + completed.join('') + '</div>') : '';
    const dayTitle = new Date(day + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const dateControls = '<div class="day-date-controls"><button class="btn btn-sm" data-action="myday-shift" data-delta="-1" aria-label="Día anterior">←</button><button class="btn btn-sm" data-action="myday-today">Hoy</button><strong>' + esc(dayTitle) + '</strong><button class="btn btn-sm" data-action="myday-shift" data-delta="1" aria-label="Día siguiente">→</button></div>';
    const reminders = CORE.reminderItems(data, outstanding);
    const extraItems = reminders.filter(item => ['quote', 'work', 'invoice'].includes(item.type));
    const remindersToday = CORE.remindersForDay(extraItems, day);
    const remindersNext = extraItems.filter(item => item.date > day && item.date <= dayEnd);
    const reminderRows = [...remindersToday, ...remindersNext].map(item => row(item.title, item.label, '',
      '<span class="row-date">' + esc(dateFmt(item.date)) + '</span>' +
      (item.type === 'invoice' ? btn('Registrar cobro', 'payment', 'btn-sm', ' data-id="' + esc(item.id) + '"')
        : workflowButton(item.type, data[TYPE_COLLECTION[item.type]].find(record => record.id === item.id))), '', item.id, item.type)).join('');
    const deadlines = reminderRows ? card('Presupuestos, instalaciones y cobros', '<div class="list">' + reminderRows + '</div>', 'Pendientes y próximos siete días') : '';
    return header('ORGANIZACIÓN PERSONAL', 'Mi día', 'Consulta lo urgente, planifica la semana y cambia de fecha para preparar el trabajo.', newBtn('task', 'Nueva tarea')) + dateControls + renderReminderSettings() + deadlines + renderCallQueue(leads) +
      '<div class="kpis">' + kpi('Asuntos pendientes', items.length, tasks.filter(t => t.due < day).length + ' tareas vencidas a esta fecha', '◉') + kpi('Citas', events.length, 'para el día seleccionado', '◷') + kpi('Seguimientos', leads.length, 'oportunidades pendientes', '✳') + kpi('Tareas próximos 7 días', upcoming.length, 'desde la fecha elegida', '☷') + '</div>' +
      '<div class="grid-2 day-grid">' + card('Pendientes · ' + dateFmt(day, { weekday: 'long', day: 'numeric', month: 'long' }), todayContent, items.length ? 'Ordenado por fecha y hora' : 'Sin pendientes') + card('Próximos siete días', upcomingContent, 'Planifica con margen', '<button class="text-link" data-view="agenda">Abrir agenda →</button>') + '</div>' + completedCard;
  }

  function renderVisits() {
    let visits = data.events.filter(e => e.kind === 'Visita de obra');
    if (searchText) visits = visits.filter(e => normalizeSearchText(JSON.stringify(e) + ' ' + workName(e.workId) + ' ' + clientName(e.clientId) + ' ' + teamName(e.owner)).includes(normalizeSearchText(searchText)));
    if (islandFilter !== 'all') visits = visits.filter(e => {
      const work = data.works.find(item => item.id === e.workId);
      const client = data.clients.find(item => item.id === e.clientId) || (work && data.clients.find(item => item.id === work.clientId));
      return (e.island || (work && work.island) || (client && client.island) || '') === islandFilter;
    });
    visits.sort((a, b) => String(a.date + (a.time || '')).localeCompare(String(b.date + (b.time || ''))));
    const list = visits.length ? '<div class="list">' + visits.map(e => {
      const work = data.works.find(item => item.id === e.workId);
      const client = data.clients.find(item => item.id === e.clientId) || (work && data.clients.find(item => item.id === work.clientId));
      const island = e.island || (work && work.island) || (client && client.island) || '';
      const address = siteAddress(e, work, client);
      const coords = siteCoordinates(e) || siteCoordinates(work) || siteCoordinates(client);
      const mapRecord = coords ? { latitude: coords[0], longitude: coords[1] } : null;
      const message = 'Hola ' + (client && (client.name || client.company) || 'buenos días') + ', te confirmo la visita ' + (e.title ? '«' + e.title + '» ' : '') + 'para ' + dateFmt(e.date) + (e.time ? ' a las ' + e.time : '') + (address ? ' en ' + address : '') + '. · ' + (data.company.name || 'Tu empresa');
      const arrival = whatsappUrl(client && client.phone, message);
      const actions = (address || coords ? '<a class="btn btn-sm" href="' + esc(directionsUrl(mapRecord, address, island)) + '" target="_blank" rel="noopener">↗ Ruta</a>' : '') + '<a class="btn btn-sm" href="' + esc(grafcanViewerUrl(mapRecord, island)) + '" target="_blank" rel="noopener">GRAFCAN</a>' + (arrival ? '<a class="btn btn-sm" href="' + esc(arrival) + '" target="_blank" rel="noopener">Avisar</a>' : '') + '<button type="button" class="tiny-btn" data-action="edit" data-type="event" data-id="' + esc(e.id) + '">Editar</button>';
      return '<div class="row-item visit-row"><span class="visit-date"><b>' + esc(dateFmt(e.date, { day: '2-digit' })) + '</b><small>' + esc(dateFmt(e.date, { month: 'short' })) + '</small></span><div class="row-main" data-action="detail" data-type="event" data-id="' + esc(e.id) + '"><div class="row-title">' + esc(e.title) + badge(!isEventOpen(e) ? e.status : e.date < today ? 'Pendiente de confirmar' : e.date === today ? 'Hoy' : 'Programada') + '</div><div class="row-sub">' + esc([e.time, workName(e.workId), client && (client.company || client.name), address, island, e.owner ? teamName(e.owner) : ''].filter(Boolean).join(' · ') || 'Sin obra ni cliente asociados') + '</div></div><div class="row-end row-quick-actions">' + actions + workflowButton('event', e) + '</div></div>';
    }).join('') + '</div>' : empty(searchText || islandFilter !== 'all' ? 'No hay visitas con estos filtros' : 'Aún no hay visitas programadas', searchText || islandFilter !== 'all' ? 'Cambia la búsqueda o selecciona otra isla.' : 'Añade una visita desde aquí y se vinculará a la agenda, el cliente y la obra.', 'event', 'Programar visita', ' data-kind="Visita de obra"');
    const toolbar = '<div class="toolbar"><div class="search"><input id="search-input" type="search" value="' + esc(searchText) + '" placeholder="Buscar visita, cliente u obra…" aria-label="Buscar visitas"></div><select id="island-filter" aria-label="Filtrar por isla">' + islandOptions(islandFilter) + '</select><span class="muted small">' + visits.length + (visits.length === 1 ? ' visita' : ' visitas') + '</span></div>';
    const next = visits.filter(e => isEventOpen(e) && e.date >= today).length;
    return header('TRABAJO EN CAMPO', 'Visitas', 'Planifica visitas de obra y consulta rápidamente a quién y dónde tienes que ir.', newBtn('event', 'Programar visita', ' data-kind="Visita de obra"')) +
      '<div class="kpis">' + kpi('Visitas próximas', next, 'incluye las de hoy', '⌖') + kpi('Obras activas', data.works.filter(w => w.status === 'En curso').length, 'con planificación en curso', '▦') + kpi('Equipo disponible', data.team.filter(p => p.active !== false).length, 'responsables registrados', '♧') + kpi('Clientes', data.clients.length, 'contactos en cartera', '♙') + '</div>' + card('Agenda de visitas', toolbar + list, 'Cada visita queda guardada también en la agenda general');
  }

  function renderTaskCategory(page) {
    const config = {
      incidents: { category: 'Incidencia', title: 'Incidencias', eyebrow: 'ATENCIÓN AL CLIENTE', description: 'Registra avisos, garantías y problemas pendientes de resolver.', singular: 'incidencia' },
      maintenance: { category: 'Mantenimiento', title: 'Mantenimiento', eyebrow: 'POSTVENTA', description: 'Organiza revisiones preventivas y trabajos de mantenimiento.', singular: 'mantenimiento' },
      checklists: { category: 'Checklist', title: 'Checklists', eyebrow: 'CONTROL DE CALIDAD', description: 'Prepara listas de comprobación para que ninguna entrega se quede a medias.', singular: 'checklist' }
    }[page];
    const tasks = data.tasks.filter(t => t.category === config.category).filter(t => !searchText || normalizeSearchText(JSON.stringify(t)).includes(normalizeSearchText(searchText))).slice().sort((a, b) => Number(!isTaskOpen(a)) - Number(!isTaskOpen(b)) || (a.due || '9999').localeCompare(b.due || '9999'));
    const actions = newBtn('task', 'Nueva ' + config.singular, ' data-category="' + esc(config.category) + '"');
    const toolbar = '<div class="toolbar"><div class="search"><input id="search-input" type="search" value="' + esc(searchText) + '" placeholder="Buscar ' + config.title.toLocaleLowerCase('es') + '…" aria-label="Buscar ' + config.title + '"></div><span class="muted small">' + tasks.length + (tasks.length === 1 ? ' registro' : ' registros') + '</span></div>';
    const content = tasks.length ? '<div class="list">' + tasks.map(t => renderListRow('tasks', t)).join('') + '</div>' : empty(searchText ? 'No se encontraron resultados' : 'Todavía no hay ' + config.title.toLocaleLowerCase('es'), searchText ? 'Prueba con otra búsqueda.' : 'Crea el primero para organizar el seguimiento.', 'task', 'Crear ' + config.singular, ' data-category="' + esc(config.category) + '"');
    return header(config.eyebrow, config.title, config.description, actions) + '<section class="card">' + toolbar + content + '</section>';
  }

  function renderTeam() {
    const people = data.team.slice().sort((a, b) => (a.active === false) - (b.active === false) || String(a.name || '').localeCompare(String(b.name || ''), 'es'));
    const list = people.length ? '<div class="team-grid">' + people.map(p => '<article class="team-card"><div class="team-card-top"><span class="team-avatar">' + esc((p.name || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase()) + '</span><span class="team-state ' + (p.active === false ? 'inactive' : '') + '">' + (p.active === false ? 'Inactivo' : 'Activo') + '</span></div><h3>' + esc(p.name) + '</h3><p>' + esc(p.role || 'Sin puesto indicado') + '</p><div class="team-contact">' + (p.phone ? '<a href="tel:' + esc(p.phone) + '">' + esc(p.phone) + '</a>' : '') + (p.email ? '<a href="mailto:' + esc(p.email) + '">' + esc(p.email) + '</a>' : '') + '</div><div class="team-card-actions"><button type="button" class="btn btn-sm" data-action="detail" data-type="team" data-id="' + esc(p.id) + '">Ver ficha</button><button type="button" class="btn btn-sm" data-action="edit" data-type="team" data-id="' + esc(p.id) + '">Editar</button></div></article>').join('') + '</div>' : empty('Aún no has añadido a tu equipo', 'Añade las personas que participan en las obras y asígnalas después a tareas y visitas.', 'team', 'Añadir persona');
    return header('OPERACIONES', 'Equipo', 'Responsables y colaboradores de tu empresa.', newBtn('team', 'Añadir persona')) + '<div class="team-summary">' + kpi('Personas activas', people.filter(p => p.active !== false).length, 'disponibles para asignación', '♧') + kpi('Obras con responsable', new Set(data.works.filter(w => w.owner).map(w => w.owner)).size, 'responsables asignados', '▦') + kpi('Tareas asignadas', data.tasks.filter(t => t.owner && isTaskOpen(t)).length, 'trabajos abiertos', '☷') + '</div>' + card('Personas y colaboradores', list, people.length + ' fichas de equipo');
  }
  function kpi(label, value, note, symbol) { return '<div class="kpi"><div class="kpi-label"><span>' + esc(label) + '</span><span class="kpi-symbol">' + symbol + '</span></div><div class="kpi-value">' + esc(value) + '</div><div class="kpi-note">' + esc(note) + '</div></div>'; }
  function defaultProbability(stage) { return ({ Nuevo: 10, Contactado: 25, Cualificado: 50, 'Propuesta enviada': 75 })[stage] || 0; }

  const PAGE_CONFIG = {
    leads: { title: 'Leads', sub: 'Sigue las oportunidades desde el primer contacto hasta el cierre.', type: 'lead', singular: 'lead', collection: 'leads', filter: 'lead', fields: ['stage'] },
    clients: { title: 'Clientes', sub: 'Contactos, empresas y el historial de su relación contigo.', type: 'client', singular: 'cliente', collection: 'clients' },
    works: { title: 'Obras', sub: 'Cada proyecto con su cliente, planificación, presupuesto y avance.', type: 'work', singular: 'obra', collection: 'works', filter: 'work', fields: ['status'] },
    tasks: { title: 'Tareas', sub: 'Responsables, prioridades y fechas límite en un solo sitio.', type: 'task', singular: 'tarea', collection: 'tasks', filter: 'task', fields: ['status', 'priority'] },
    quotes: { title: 'Presupuestos', sub: 'Prepara propuestas, controla su estado y conviértelas en facturas.', type: 'quote', singular: 'presupuesto', collection: 'quotes', filter: 'quote', fields: ['status'] },
    documents: { title: 'Documentos', sub: 'Adjunta facturas, fotos, planos, contratos y otros archivos a tus clientes y obras.', type: 'document', singular: 'documento', collection: 'documents' }
  };
  function islandOptions(selectedIsland) {
    return '<option value="all">Todas las islas</option>' + CANARY_ISLANDS.map(island => '<option value="' + esc(island) + '"' + (selectedIsland === island ? ' selected' : '') + '>' + esc(island) + '</option>').join('');
  }
  function renderKanbanBoard(key, items) {
    const isLead = key === 'leads';
    const isTask = key === 'tasks';
    const type = isLead ? 'lead' : isTask ? 'task' : 'work';
    const stages = STATUS[isLead ? 'lead' : isTask ? 'task' : 'work'];
    const field = isLead ? 'stage' : 'status';
    const columns = stages.map(stage => {
      const cards = items.filter(item => (item[field] || stages[0]) === stage);
      const cardRows = cards.map(item => {
        const title = isLead ? (item.name || item.company || 'Lead sin nombre') : isTask ? (item.title || 'Tarea sin título') : (item.name || 'Obra sin nombre');
        const linkedClient = !isLead ? data.clients.find(client => client.id === item.clientId) : null;
        const taskWork = isTask ? data.works.find(work => work.id === item.workId) : null;
        const itemIsland = item.island || (linkedClient && linkedClient.island) || (taskWork && taskWork.island) || '';
        const info = isLead
          ? [item.company && item.name ? item.company : '', item.island, item.nextDate ? 'Seguimiento ' + dateFmt(item.nextDate) : 'Sin próximo paso'].filter(Boolean).join(' · ')
          : isTask ? [item.category || 'General', item.priority ? 'Prioridad ' + item.priority : '', item.due ? ((item.due < today && isTaskOpen(item)) ? 'Vencida ' : 'Vence ') + dateFmt(item.due) : 'Sin fecha', workName(item.workId) || selected(data.clients, item.clientId)].filter(Boolean).join(' · ')
          : [selected(data.clients, item.clientId), itemIsland, item.end ? 'Entrega ' + dateFmt(item.end) : 'Sin fecha de entrega'].filter(Boolean).join(' · ');
        const amount = isLead ? money(item.value) : isTask ? '' : money(item.budget);
        const select = '<label class="kanban-move-label" for="move-' + type + '-' + esc(item.id) + '">Mover a</label><select class="kanban-move" id="move-' + type + '-' + esc(item.id) + '" data-move-type="' + type + '" data-id="' + esc(item.id) + '" aria-label="Mover ' + esc(title) + ' a otra fase">' + stages.map(option => '<option value="' + esc(option) + '"' + (option === stage ? ' selected' : '') + '>' + esc(option) + '</option>').join('') + '</select>';
        return '<article class="kanban-card" draggable="true" data-drag-type="' + type + '" data-drag-id="' + esc(item.id) + '"><button type="button" class="kanban-card-open" data-action="detail" data-type="' + type + '" data-id="' + esc(item.id) + '"><span class="kanban-drag-handle" aria-hidden="true">⠿</span><strong>' + esc(title) + '</strong><span>' + esc(info || 'Sin información adicional') + '</span>' + (!isTask ? '<span class="kanban-card-bottom"><b>' + esc(amount) + '</b>' + (isLead && item.owner ? '<small>' + esc(teamName(item.owner)) + '</small>' : !isLead ? '<small>' + Math.round(num(item.progress)) + '% completado</small>' : '') + '</span>' : item.owner ? '<span class="kanban-card-bottom"><small>' + esc(teamName(item.owner)) + '</small></span>' : '') + (!isLead && !isTask ? '<span class="progress"><i style="width:' + Math.min(100, Math.max(0, num(item.progress))) + '%"></i></span>' : '') + '</button>' + select + (isTask ? taskStatusButton(item.id, item.status) : '') + '</article>';
      }).join('');
      return '<section class="kanban-column" data-drop-type="' + type + '" data-drop-status="' + esc(stage) + '"><header><strong>' + esc(stage) + '</strong><span>' + cards.length + '</span></header><div class="kanban-column-cards">' + (cardRows || '<p class="kanban-empty">Suelta aquí para mover a esta fase</p>') + '</div></section>';
    }).join('');
    return '<div class="kanban-board" aria-label="Tablero por fases de ' + (isLead ? 'leads' : isTask ? 'tareas' : 'obras') + '">' + columns + '</div>';
  }
  function renderListView(key) {
    const cfg = PAGE_CONFIG[key];
    if (!cfg) return renderDashboard();
    const headerActions = newBtn(cfg.type, 'Nuevo ' + cfg.singular);
    const head = header(key === 'leads' || key === 'quotes' ? 'COMERCIAL' : key === 'works' ? 'OPERACIONES' : key === 'tasks' ? 'ORGANIZACIÓN' : key === 'documents' ? 'ADMINISTRACIÓN' : 'RELACIONES', cfg.title, cfg.sub, headerActions);
    let items = data[cfg.collection].slice();
    const q = normalizeSearchText(searchText);
    if (q) items = items.filter(x => normalizeSearchText(JSON.stringify(x) + ' ' + clientName(x.clientId) + ' ' + workName(x.workId) + ' ' + teamName(x.owner)).includes(q));
    if (filterValue !== 'all') items = items.filter(x => [x.stage, x.status, x.priority, x.kind].includes(filterValue));
    if (islandFilter !== 'all' && ['leads', 'clients', 'works'].includes(key)) items = items.filter(x => (x.island || (key === 'works' ? (data.clients.find(client => client.id === x.clientId) || {}).island : '')) === islandFilter);
    if (key === 'tasks') items.sort((a, b) => Number(!isTaskOpen(a)) - Number(!isTaskOpen(b)) || (a.due || '9999').localeCompare(b.due || '9999'));
    else items.sort((a, b) => (key === 'clients' ? Number(b.pinned === 'Importante') - Number(a.pinned === 'Importante') : 0) || String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
    const toolbar = '<div class="toolbar"><div class="search"><input id="search-input" type="search" value="' + esc(searchText) + '" placeholder="Buscar ' + esc(cfg.title.toLowerCase()) + '..." aria-label="Buscar ' + esc(cfg.title.toLowerCase()) + '"></div>' + (cfg.fields ? '<select id="filter-select" aria-label="Filtrar por estado"><option value="all">Todos los estados</option>' + STATUS[cfg.filter].map(s => '<option value="' + esc(s) + '"' + (filterValue === s ? ' selected' : '') + '>' + esc(s) + '</option>').join('') + (key === 'tasks' ? '<option value="Alta"' + (filterValue === 'Alta' ? ' selected' : '') + '>Alta</option><option value="Media"' + (filterValue === 'Media' ? ' selected' : '') + '>Media</option><option value="Baja"' + (filterValue === 'Baja' ? ' selected' : '') + '>Baja</option>' : '') + '</select>' : '') + (['leads', 'clients', 'works'].includes(key) ? '<select id="island-filter" aria-label="Filtrar por isla">' + islandOptions(islandFilter) + '</select>' : '') + '<span class="muted small">' + items.length + (items.length === 1 ? ' registro' : ' registros') + '</span></div>';
    const hasBoard = ['leads', 'works', 'tasks'].includes(key);
    const boardDescription = key === 'leads' ? 'Arrastra cada oportunidad a otra fase; en móvil, usa el asa ⠿. También puedes elegir «Mover a». Abre la ficha para contactar o convertirla en cliente.' : key === 'tasks' ? 'Arrastra las tareas para cambiar su estado; en móvil, usa el asa ⠿. También puedes elegir «Mover a».' : 'Arrastra las obras a la fase siguiente; en móvil, usa el asa ⠿. También puedes elegir «Mover a» para actualizar su estado.';
    const modeToggle = hasBoard ? '<div class="board-toolbar"><p>' + esc(boardDescription) + '</p><div class="view-switch" aria-label="Vista de registros"><button type="button" class="' + (viewModes[key] === 'board' ? 'active' : '') + '" data-action="toggle-view-mode" data-view-mode="board" data-list-key="' + key + '">Kanban</button><button type="button" class="' + (viewModes[key] === 'list' ? 'active' : '') + '" data-action="toggle-view-mode" data-view-mode="list" data-list-key="' + key + '">Lista</button></div></div>' : '';
    const content = !items.length ? empty(q || filterValue !== 'all' || islandFilter !== 'all' ? 'No se encontraron resultados' : 'Todavía no hay registros', q ? 'Prueba con otra búsqueda.' : 'Crea el primero para empezar a organizarlo.', cfg.type, 'Crear ' + cfg.singular) : hasBoard && viewModes[key] === 'board' ? renderKanbanBoard(key, items) : '<div class="list">' + items.map(x => renderListRow(key, x)).join('') + '</div>';
    return head + '<section class="card">' + modeToggle + toolbar + content + '</section>';
  }

  function renderListRow(key, x) {
    if (key === 'leads') {
      const nextAction = x.clientId
        ? '<button type="button" class="btn btn-sm" data-action="detail" data-type="client" data-id="' + esc(x.clientId) + '">Abrir cliente →</button>'
        : x.stage !== 'Perdido' ? '<button type="button" class="btn btn-sm btn-primary" data-action="convert-lead" data-id="' + esc(x.id) + '">Pasar a cliente →</button>' : '<button type="button" class="btn btn-sm" data-action="detail" data-type="lead" data-id="' + esc(x.id) + '">Ver oportunidad →</button>';
      return '<div class="row-item list-flow-row"><div class="row-main" data-action="detail" data-type="lead" data-id="' + esc(x.id) + '"><div class="row-title">' + esc(x.name || x.company) + badge(x.stage) + '</div><div class="row-sub">' + esc((x.company && x.name ? x.company + ' · ' : '') + (x.island ? x.island + ' · ' : '') + (x.source || 'Origen sin indicar') + (x.nextDate ? ' · próximo paso ' + dateFmt(x.nextDate) : ' · sin seguimiento')) + '</div></div><div class="row-end"><div class="row-value-block"><div class="row-amount">' + esc(money(x.value)) + '</div><div class="row-date">' + esc(x.owner ? teamName(x.owner) : 'Valor estimado') + '</div></div>' + nextAction + '</div></div>';
    }
    if (key === 'clients') return '<div class="row-item list-flow-row"><div class="row-main" data-action="detail" data-type="client" data-id="' + esc(x.id) + '"><div class="row-title">' + (x.pinned === 'Importante' ? '<span aria-label="Cliente importante">★ </span>' : '') + esc(x.company || x.name) + '</div><div class="row-sub">' + esc([x.name && x.company ? x.name : '', x.island, x.email, x.phone, data.works.filter(w => w.clientId === x.id).length + ' obras'].filter(Boolean).join(' · ')) + '</div></div><div class="row-end"><span class="row-date">' + esc(x.city || '') + '</span><button type="button" class="btn btn-sm" data-action="quick-new" data-type="work" data-client-id="' + esc(x.id) + '">＋ Crear obra</button></div></div>';
    if (key === 'works') return '<div class="row-item list-flow-row"><div class="row-main" data-action="detail" data-type="work" data-id="' + esc(x.id) + '"><div class="row-title">' + esc(x.name) + badge(x.status) + '</div><div class="row-sub">' + esc(selected(data.clients, x.clientId) + (x.island ? ' · ' + x.island : '') + (x.address ? ' · ' + x.address : '') + (x.end ? ' · entrega ' + dateFmt(x.end) : '')) + '</div><div class="progress" style="margin-top:8px"><i style="width:' + Math.min(100, Math.max(0, num(x.progress))) + '%"></i></div></div><div class="row-end"><div class="row-value-block"><div class="row-amount">' + esc(money(x.budget)) + '</div><div class="row-date">' + esc(Math.round(num(x.progress)) + '% completado') + '</div></div><div class="row-quick-actions"><button type="button" class="btn btn-sm" data-action="quick-new" data-type="task" data-client-id="' + esc(x.clientId || '') + '" data-work-id="' + esc(x.id) + '">＋ Tarea</button><button type="button" class="btn btn-sm" data-action="quick-new" data-type="quote" data-client-id="' + esc(x.clientId || '') + '" data-work-id="' + esc(x.id) + '">Presupuesto</button>' + workQuickActions(x) + '</div></div></div>';
    if (key === 'tasks') {
      return '<div class="row-item"><div class="row-main" data-action="detail" data-type="task" data-id="' + esc(x.id) + '"><div class="row-title">' + esc(x.title) + badge(x.status) + badge(x.category || 'General') + badge(x.priority || 'Media') + '</div><div class="row-sub">' + esc(workName(x.workId) || selected(data.clients, x.clientId) || 'Sin proyecto') + (x.owner ? ' · ' + teamName(x.owner) : '') + '</div></div><div class="row-end"><span class="row-date">' + esc(x.due ? 'Vence ' + dateFmt(x.due) : 'Sin fecha') + '</span>' + taskStatusButton(x.id, x.status) + '</div></div>';
    }
    if (key === 'quotes') return row(x.title || ('Presupuesto ' + x.number), selected(data.clients, x.clientId) + (x.workId ? ' · ' + workName(x.workId) : '') + (x.validUntil ? ' · válido hasta ' + dateFmt(x.validUntil) : ''), x.status, amountEnd(total(x), dateFmt(x.date)), '', x.id, 'quote');
    return '<div class="row-item" data-action="detail" data-type="document" data-id="' + esc(x.id) + '"><div class="row-main"><div class="row-title">' + esc(x.title) + badge(x.kind || 'Documento') + '</div><div class="row-sub">' + esc(workName(x.workId) || selected(data.clients, x.clientId) || 'Sin asociar') + (x.notes ? ' · ' + esc(x.notes) : '') + '</div></div><div class="row-end">' + documentAction(x) + '<div class="row-actions"><button class="tiny-btn" data-action="edit" data-type="document" data-id="' + esc(x.id) + '">Editar</button><button class="tiny-btn danger" data-action="delete" data-type="document" data-id="' + esc(x.id) + '">Eliminar</button></div></div></div>';
  }

  function renderFinance() {
    const invoices = data.invoices.slice().sort((a, b) => String(b.date || '').localeCompare(a.date || ''));
    const expenses = data.expenses.slice().sort((a, b) => String(b.date || '').localeCompare(a.date || ''));
    const due = invoices.reduce((s, x) => s + outstanding(x), 0);
    const paid = data.payments.reduce((s, x) => s + num(x.amount), 0);
    const month = today.slice(0, 7);
    const monthExpenses = expenses.filter(x => (x.date || '').slice(0, 7) === month).reduce((s, x) => s + num(x.amount), 0);
    const invRows = invoices.length ? '<div class="list">' + invoices.map(i => {
      const balance = outstanding(i);
      const status = i.status === 'Borrador' ? 'Borrador' : balance <= 0 ? 'Pagada' : paidFor(i) > 0 ? 'Parcial' : (i.due && i.due < today ? 'Vencida' : i.status);
      const actions = (balance > 0 ? '<button class="tiny-btn" data-action="payment" data-id="' + esc(i.id) + '" title="Registrar cobro">＋ cobro</button>' : '') + '<button class="tiny-btn" data-action="edit" data-type="invoice" data-id="' + esc(i.id) + '">Editar</button>';
      return '<div class="row-item"><div class="row-main" data-action="detail" data-type="invoice" data-id="' + esc(i.id) + '"><div class="row-title">' + esc(i.number || i.title || 'Factura') + badge(status) + '</div><div class="row-sub">' + esc(selected(data.clients, i.clientId) + (i.workId ? ' · ' + workName(i.workId) : '') + ' · vence ' + dateFmt(i.due)) + '</div></div><div class="row-end"><div><div class="row-amount">' + esc(money(total(i))) + '</div><div class="row-date">Pendiente ' + esc(money(balance)) + '</div></div><div class="row-actions">' + actions + '</div></div></div>';
    }).join('') + '</div>' : empty('Aún no hay facturas', 'Crea una factura para controlar vencimientos y pagos.', 'invoice', 'Nueva factura');
    const expRows = expenses.length ? '<div class="list">' + expenses.map(x => row(x.title, (x.category || 'Gasto') + ' · ' + dateFmt(x.date) + (x.workId ? ' · ' + workName(x.workId) : ''), x.paid ? 'Pagado' : 'Pendiente', amountEnd(x.amount, x.vendor || ''), '', x.id, 'expense')).join('') + '</div>' : empty('Sin gastos registrados', 'Registra costes para conocer el margen real de cada obra.', 'expense', 'Añadir gasto');
    const paymentRows = data.payments.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 8);
    const paymentContent = paymentRows.length ? '<div class="list">' + paymentRows.map(p => row(selected(data.invoices, p.invoiceId, 'Cobro') + (p.method ? ' · ' + p.method : ''), selected(data.clients, (data.invoices.find(i => i.id === p.invoiceId) || {}).clientId) + ' · ' + dateFmt(p.date), 'Cobrado', '<span class="row-amount">' + esc(money(p.amount)) + '</span>', '', p.id, 'payment')).join('') + '</div>' : empty('No hay cobros registrados', 'Al registrar un cobro en una factura aparecerá aquí.');
    return header('CONTROL FINANCIERO', 'Facturas y gastos', 'Sigue lo emitido, lo cobrado y los costes de cada obra.', newBtn('invoice', 'Nueva factura') + newBtn('expense', 'Añadir gasto')) +
      '<div class="kpis">' + kpi('Pendiente de cobro', money(due), invoices.filter(i => outstanding(i) > 0).length + ' facturas abiertas', '€') + kpi('Cobrado registrado', money(paid), data.payments.length + ' movimientos de cobro', '✓') + kpi('Gastos este mes', money(monthExpenses), monthFmt(month), '↘') + kpi('Obras con costes', new Set(expenses.filter(x => x.workId).map(x => x.workId)).size, 'con gastos asociados', '▦') + '</div>' +
      '<div class="grid-2"><div>' + card('Facturas', invRows, 'Importes, vencimientos y cobros parciales') + '<div style="margin-top:14px">' + card('Cobros recientes', paymentContent, 'Últimos pagos recibidos') + '</div></div>' + card('Gastos', expRows, 'Vincula los costes a cada obra') + '</div>';
  }

  function renderAgenda() {
    const start = agendaMonth + '-01';
    const end = CORE.monthEndKey(agendaMonth);
    const events = data.events.filter(e => e.date >= start && e.date <= end).map(e => Object.assign({ _kind: 'event' }, e));
    const tasks = data.tasks.filter(t => isTaskOpen(t) && t.due >= start && t.due <= end).map(t => Object.assign({ _kind: 'task', date: t.due, title: t.title, owner: t.owner, linkId: t.id }));
    const leads = data.leads.filter(l => l.nextDate && l.nextDate >= start && l.nextDate <= end && !['Ganado', 'Perdido'].includes(l.stage)).map(l => ({ id: l.id, _kind: 'lead', date: l.nextDate, title: 'Seguimiento · ' + (l.company || l.name), notes: l.phone || l.email }));
    const all = events.concat(tasks, leads).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    const groups = new Map();
    all.forEach(x => { if (!groups.has(x.date)) groups.set(x.date, []); groups.get(x.date).push(x); });
    const body = groups.size ? Array.from(groups, ([date, items]) => '<div class="agenda-date"><div class="date-block"><b>' + dateFmt(date, { day: '2-digit' }) + '</b><small>' + esc(dateFmt(date, { weekday: 'short' })) + '</small></div><div class="timeline">' + items.map(x => '<div class="timeline-entry"><div><strong>' + esc(x.title) + '</strong> ' + badge(x._kind === 'task' ? 'Tarea' : x._kind === 'lead' ? 'Lead' : (x.status === 'Realizada' || x.status === 'Cancelada' ? x.status : x.kind || 'Evento')) + '<div><span>' + esc((x.time ? x.time + ' · ' : '') + (workName(x.workId) || selected(data.clients, x.clientId) || x.notes || '')) + '</span></div></div><button class="tiny-btn" data-action="detail" data-type="' + x._kind + '" data-id="' + esc(x.id || x.linkId) + '">Abrir</button>' + (x._kind === 'task' ? taskStatusButton(x.linkId) : x._kind === 'event' ? workflowButton('event', x) : '') + '</div>').join('') + '</div></div>').join('') : empty('Agenda despejada', 'Añade una cita o programa un seguimiento y aparecerá aquí.', 'event', 'Crear cita');
    const monthLabel = monthFmt(agendaMonth);
    return header('PLANIFICACIÓN', 'Agenda', 'Citas, fechas de entrega, tareas y seguimientos comerciales.', newBtn('event', 'Nueva cita')) +
      '<section class="card"><div class="card-head"><div><h2>' + esc(monthLabel) + '</h2><p>Vista mensual de los próximos pasos</p></div><div class="head-actions"><button class="btn btn-sm" data-action="month-shift" data-delta="-1">←</button><button class="btn btn-sm" data-action="month-today">Hoy</button><button class="btn btn-sm" data-action="month-shift" data-delta="1">→</button></div></div>' + body + '</section>';
  }
  function upcomingCount() { return data.events.filter(e => isEventOpen(e) && e.date >= today).length + data.tasks.filter(t => isTaskOpen(t) && t.due === today).length; }

  function renderReports() {
    const month = today.slice(0, 7);
    const open = data.leads.filter(l => !['Ganado', 'Perdido'].includes(l.stage));
    const win = data.leads.filter(l => l.stage === 'Ganado');
    const financial = CORE.financialMetrics(data.invoices, data.payments, data.expenses, month);
    const monthDifference = financial.monthBaseInvoiced - financial.monthRecordedCosts;
    const workRows = data.works.length ? '<div class="table-wrap"><table><thead><tr><th>Obra</th><th>Cliente</th><th>Estado</th><th class="numeric">Presupuesto</th><th class="numeric">Avance</th><th class="numeric">Gastos</th></tr></thead><tbody>' + data.works.map(w => '<tr><td><strong>' + esc(w.name) + '</strong></td><td>' + esc(selected(data.clients, w.clientId)) + '</td><td>' + badge(w.status) + '</td><td class="numeric">' + esc(money(w.budget)) + '</td><td class="numeric">' + esc(num(w.progress) + '%') + '</td><td class="numeric">' + esc(money(data.expenses.filter(e => e.workId === w.id).reduce((s, e) => s + num(e.amount), 0))) + '</td></tr>').join('') + '</tbody></table></div>' : empty('Sin obras para analizar', 'Crea obras para consultar su presupuesto y costes.', 'work', 'Crear obra');
    return header('ANÁLISIS', 'Informes', 'Una lectura rápida del estado comercial y financiero.', '<button class="btn" data-action="print">Imprimir / PDF</button><button class="btn" data-action="export-report">Exportar CSV</button>') +
      '<div class="kpis">' + kpi('Leads activos', open.length, money(open.reduce((s, x) => s + num(x.value), 0)) + ' de valor potencial', '✳') + kpi('Conversión ganada', win.length + (data.leads.length ? ' / ' + data.leads.length : ''), data.leads.length ? Math.round(win.length / data.leads.length * 100) + '% del total' : 'Sin leads todavía', '↗') + kpi('Facturado acumulado', money(financial.totalInvoiced), 'Base ' + money(financial.baseInvoiced) + ' · IGIC ' + money(financial.taxCharged), '€') + kpi('Gastos registrados', money(financial.recordedCosts), 'Importe anotado; IGIC sin separar', '↘') + '</div>' +
      '<div class="grid-2 grid-even">' + card('Actividad financiera · ' + monthFmt(month), '<div class="list">' + row('Base facturada', 'Antes de IGIC', '', '<span class="row-amount">' + esc(money(financial.monthBaseInvoiced)) + '</span>') + row('IGIC en facturas', 'Calculado con el tipo de cada factura', '', '<span class="row-amount">' + esc(money(financial.monthTaxCharged)) + '</span>') + row('Total facturado', 'Base más IGIC', '', '<span class="row-amount">' + esc(money(financial.monthTotalInvoiced)) + '</span>') + row('Gastos anotados', 'Tal como se introdujeron', '', '<span class="row-amount">' + esc(money(financial.monthRecordedCosts)) + '</span>') + row('Diferencia orientativa', 'Base facturada menos gastos anotados', '', '<span class="row-amount">' + esc(money(monthDifference)) + '</span>') + '</div><p class="modal-note">La diferencia es solo orientativa, no un beneficio contable o fiscal. Los gastos no separan automáticamente su IGIC y pueden haberse anotado con o sin impuesto.</p>', 'Ventas, impuesto y gastos se muestran por separado') + card('Datos de la empresa', '<div class="list">' + row('Clientes', String(data.clients.length), '', '') + row('Obras activas', String(data.works.filter(w => w.status === 'En curso').length), '', '') + row('Tareas pendientes', String(data.tasks.filter(t => isTaskOpen(t)).length), '', '') + row('Presupuestos enviados', String(data.quotes.filter(q => q.status === 'Enviada').length), '', '') + '</div>', 'Actividad registrada') + '</div><div style="margin-top:14px">' + card('Rentabilidad por obra', workRows, 'Presupuesto frente a gastos asociados') + '</div>';
  }

  function coelcaCsvCells(line, delimiter) {
    const cells = [];
    let value = '';
    let quoted = false;
    for (let index = 0; index < line.length; index++) {
      const character = line[index];
      if (character === '"' && quoted && line[index + 1] === '"') { value += '"'; index++; }
      else if (character === '"') quoted = !quoted;
      else if (character === delimiter && !quoted) { cells.push(value.trim()); value = ''; }
      else value += character;
    }
    cells.push(value.trim());
    return cells;
  }
  function coelcaCsvNumber(value) {
    let textValue = String(value == null ? '' : value).trim().replace(/[€\s]/g, '').replace(/[^\d,.-]/g, '');
    if (!textValue) return NaN;
    if (textValue.includes(',') && textValue.includes('.')) textValue = textValue.lastIndexOf(',') > textValue.lastIndexOf('.') ? textValue.replace(/\./g, '').replace(',', '.') : textValue.replace(/,/g, '');
    else if (textValue.includes(',')) textValue = textValue.replace(',', '.');
    else if (/\.\d{3}$/.test(textValue)) textValue = textValue.replace(/\./g, '');
    const parsed = Number(textValue);
    return Number.isFinite(parsed) ? parsed : NaN;
  }
  function parseCoelcaCostCsv(textValue, includesTax) {
    const lines = String(textValue || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(line => line.trim());
    if (lines.length < 2) throw new Error('El archivo no contiene una cabecera y filas de productos.');
    const sample = lines.slice(0, 15);
    const delimiters = [';', '\t', ','];
    const delimiter = delimiters.sort((a, b) => sample.reduce((score, line) => score + line.split(a).length - 1, 0) - sample.reduce((score, line) => score + line.split(b).length - 1, 0)).pop();
    const rows = lines.map(line => coelcaCsvCells(line, delimiter));
    const headerKey = value => normalizeSearchText(value).replace(/[\s_-]+/g, '');
    let headerIndex = -1;
    let headers = [];
    for (let index = 0; index < Math.min(rows.length, 30); index++) {
      const candidate = rows[index].map(headerKey);
      const hasDescription = candidate.some(value => /descripcion|producto|articulo|nombre/.test(value));
      const hasCost = candidate.some(value => /coste|precio|importe|pvp|price/.test(value));
      if (hasDescription && hasCost) { headerIndex = index; headers = candidate; break; }
    }
    if (headerIndex < 0) throw new Error('No encuentro las columnas de descripción y precio. Descarga la plantilla y copia ahí la tarifa de Coelca.');
    const findColumn = patterns => headers.findIndex(value => patterns.some(pattern => pattern.test(value)));
    const referenceIndex = findColumn([/^referencia$/, /^referenciaarticulo$/, /^referenciaproducto$/, /^ref$/, /^codigo$/, /^codigoproducto$/, /^sku$/, /^articuloid$/, /^model$/]);
    const descriptionIndex = findColumn([/descripcion/, /producto/, /articulo/, /nombre/]);
    const unitIndex = findColumn([/^unidad$/, /^ud$/, /^unit$/, /unidadventa/]);
    const unitCostIndex = findColumn([/costeunitario/, /preciounitario/, /costeneto/, /precioneto/, /preciobase/, /preciosinigic/, /precioantesimpuesto/, /precio(?:de)?compra/, /coste(?:de)?compra/, /^coste$/, /^precio$/]);
    const lineAmountIndex = findColumn([/importetotal/, /^importe$/, /costetotal/, /preciototal/, /subtotal/]);
    const quantityIndex = findColumn([/^cantidad$/, /^cant\.?$/, /^qty$/, /^unidades$/, /^uds$/]);
    const taxRateIndex = findColumn([/tipodeigic/, /tipoigic/, /porcentajeigic/, /tipodeiva/, /tipoiva/, /taxrate/, /impuesto.*porcentaje/, /igic.*%/, /iva.*%/]);
    const sourceDateIndex = findColumn([/fechatarifa/, /fechaprecio/, /fechavigencia/, /vigenciadesde/, /fechaactualizacion/, /updatedate/, /pricedate/]);
    const originalPriceHeader = unitCostIndex >= 0 ? normalizeSearchText(rows[headerIndex][unitCostIndex]) : '';
    const explicitNetPrice = /sinigic|siniva|neto|baseimponible|antesdeimpuesto/.test(originalPriceHeader);
    const explicitGrossPrice = /conigic|coniva|incluyeigic|incluyeiva|impuestoincluido|preciobruto|gross/.test(originalPriceHeader);
    if (descriptionIndex < 0 || (unitCostIndex < 0 && lineAmountIndex < 0)) throw new Error('La tarifa necesita descripción y coste/precio unitario.');
    const parsed = [];
    for (let index = headerIndex + 1; index < rows.length; index++) {
      const row = rows[index].slice();
      const priceColumn = unitCostIndex >= 0 ? unitCostIndex : lineAmountIndex;
      while (row.length > headers.length && priceColumn >= 0 && priceColumn < row.length - 1 && /^-?[\d.]+$/.test(row[priceColumn]) && /^\d{1,2}$/.test(row[priceColumn + 1])) {
        row.splice(priceColumn, 2, row[priceColumn] + ',' + row[priceColumn + 1]);
      }
      const description = row[descriptionIndex] || '';
      const reference = referenceIndex >= 0 ? String(row[referenceIndex] || '').trim() : '';
      const quantity = quantityIndex >= 0 ? coelcaCsvNumber(row[quantityIndex]) : NaN;
      let unitCost = unitCostIndex >= 0 ? coelcaCsvNumber(row[unitCostIndex]) : NaN;
      if (!Number.isFinite(unitCost) && lineAmountIndex >= 0) {
        const amount = coelcaCsvNumber(row[lineAmountIndex]);
        unitCost = Number.isFinite(amount) && quantity > 0 ? amount / quantity : amount;
      }
      if (!description || !Number.isFinite(unitCost) || unitCost < 0) continue;
      const rowTaxLabel = taxRateIndex >= 0 ? String(row[taxRateIndex] || '').trim() : '';
      const rowTaxNumber = coelcaCsvNumber(rowTaxLabel.replace(/%/g, ''));
      const rowSaysTaxIncluded = /incluid|con\s*(?:igic|iva)|bruto/i.test(rowTaxLabel);
      const rowSaysNet = /sin\s*(?:igic|iva)|neto|base/i.test(rowTaxLabel);
      const normalizedCost = CORE.normalizeSupplierCost(unitCost, { explicitNet: explicitNetPrice, explicitGross: explicitGrossPrice, rowSaysNet, rowSaysTaxIncluded, rowTaxRate: rowTaxNumber, fallbackTaxRate: data.company.taxRate, includesTax });
      const sourceDate = sourceDateIndex >= 0 ? String(row[sourceDateIndex] || '').trim() : '';
      parsed.push({ reference, description: String(description).trim(), unit: unitIndex >= 0 ? String(row[unitIndex] || 'ud').trim() || 'ud' : 'ud', unitCost: normalizedCost.unitCost, costBasis: 'net', taxRateApplied: normalizedCost.taxRateApplied, sourceDate });
    }
    if (!parsed.length) throw new Error('No encontré productos con coste válido en el archivo.');
    return parsed;
  }
  async function importCoelcaCostFile(file, includesTax) {
    if (!file) return;
    try {
      const parsed = parseCoelcaCostCsv(await file.text(), includesTax);
      const importedAt = nowIso();
      const filename = String(file.name || 'tarifa Coelca').slice(0, 100);
      const updated = (data.company.coelcaCatalog || []).slice();
      let added = 0;
      parsed.forEach(entry => {
        const existingIndex = updated.findIndex(item => entry.reference && item.reference
          ? String(item.reference).toLowerCase() === entry.reference.toLowerCase()
          : normalizeSearchText(item.description) === normalizeSearchText(entry.description) && normalizeSearchText(item.unit || 'ud') === normalizeSearchText(entry.unit));
        const previous = existingIndex >= 0 ? updated[existingIndex] : null;
        const record = Object.assign({}, previous || {}, entry, {
          id: previous && previous.id || 'coelca-' + uid(),
          source: 'coelca',
          sourceFile: filename,
          costBasis: 'net',
          importedAt,
          costReferenceUrl: SOLAR_PRICE_SOURCES.coelca.url
        });
        if (existingIndex >= 0) updated[existingIndex] = record;
        else { updated.push(record); added++; }
      });
      if (!commitChange(() => {
        data.company.coelcaCatalog = updated;
        data._meta.companyUpdated = Date.now();
      })) return;
      render();
      toast(parsed.length + ' costes Coelca importados (' + added + ' nuevos). El coste importado no cambia el precio de venta.', 'good');
    } catch (error) {
      toast(error && error.message || 'No se pudo leer la tarifa de Coelca.', 'bad');
    }
  }
  function downloadCoelcaCostTemplate() {
    const contents = '\uFEFFreferencia;descripcion;unidad;coste_unitario_sin_igic\nREF-COELCA;Ejemplo: sustituir por un artículo real;ud;\n';
    const url = URL.createObjectURL(new Blob([contents], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'plantilla-costes-coelca.csv';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function renderCoelcaCostSettings(nav) {
    const items = (data.company.coelcaCatalog || []).slice().sort((a, b) => normalizeSearchText(a.description).localeCompare(normalizeSearchText(b.description), 'es'));
    const latest = items.reduce((result, item) => !result || String(item.importedAt || '') > String(result) ? item.importedAt : result, '');
    const rows = items.length ? '<div class="list">' + items.map(item => '<div class="row-item"><div class="row-main"><div class="row-title">' + esc(item.description) + '</div><div class="row-sub">' + esc([item.reference ? 'Ref. ' + item.reference : '', item.unit || 'ud', 'Coste de compra sin IGIC', item.sourceDate ? 'Tarifa ' + item.sourceDate : '', item.sourceFile || 'Tarifa Coelca'].filter(Boolean).join(' · ')) + '</div></div><div class="row-end"><strong class="row-amount">' + esc(money(item.unitCost)) + ' / ' + esc(item.unit || 'ud') + '</strong></div></div>').join('') + '</div>' : '<div class="empty-state"><strong>Aún no hay precios de Coelca</strong><p>Importa una tarifa o factura CSV una vez. Las partidas aparecerán después dentro de tus presupuestos con el coste de compra ya cargado.</p></div>';
    const updatedLabel = latest ? 'Última importación: ' + dateFmt(String(latest).slice(0, 10)) : 'Sin tarifas importadas';
    return header('PROVEEDOR', 'Ajustes', 'Costes de compra de Coelca para calcular tu beneficio real.') + nav +
      '<section class="card coelca-cost-card"><div class="card-head"><div><h2>Tarifa de compra · Coelca</h2><p>El coste se guarda aparte del precio que cobras al cliente. El beneficio se calcula como venta menos coste; los precios importados nunca se muestran al cliente.</p></div><span class="badge">' + items.length + ' productos</span></div>' +
      '<div class="coelca-import-actions"><label class="field"><span>¿Los precios del archivo incluyen IGIC?</span><select data-coelca-tax-mode><option value="net" selected>No, vienen sin IGIC</option><option value="gross">Sí, incluyen IGIC (' + esc(solarNumber(data.company.taxRate)) + '%)</option></select></label><div class="head-actions"><input id="coelca-cost-file" type="file" accept=".csv,.txt,text/csv,text/plain" hidden><button type="button" class="btn btn-primary" data-action="coelca-import-file">Importar tarifa CSV de Coelca</button><button type="button" class="btn" data-action="coelca-cost-template">Descargar plantilla</button></div></div>' +
      '<p class="modal-note coelca-cost-help">Formato recomendado: <strong>referencia;descripcion;unidad;coste_unitario_sin_igic</strong>. Lee el tipo de IGIC/IVA de cada fila cuando el CSV lo incluye; si no, usa el selector. Un encabezado que diga «sin IGIC», «neto» o «base» prevalece y evita descontar el impuesto dos veces. <a href="' + esc(SOLAR_PRICE_SOURCES.coelca.url) + '" target="_blank" rel="noopener">Abrir catálogo público de Coelca ↗</a>. ' + esc(updatedLabel) + '</p>' + rows +
      (items.length ? '<div class="head-actions"><button type="button" class="btn btn-danger btn-sm" data-action="coelca-clear-costs">Vaciar costes importados</button></div>' : '') + '</section>';
  }
  function renderSyncConflictsPanel() {
    const conflicts = data._meta.syncConflicts || [];
    if (!conflicts.length) return '';
    const titles = { leads: 'lead', clients: 'cliente', works: 'obra', tasks: 'tarea', quotes: 'presupuesto', invoices: 'factura', payments: 'cobro', expenses: 'gasto', events: 'cita', documents: 'documento', team: 'persona' };
    const rows = conflicts.slice(0, 30).map(conflict => {
      const localAction = '<button type="button" class="tiny-btn" data-action="resolve-sync-conflict" data-id="' + esc(conflict.id) + '" data-version="local">Conservar este dispositivo</button>';
      const remoteAction = '<button type="button" class="tiny-btn" data-action="resolve-sync-conflict" data-id="' + esc(conflict.id) + '" data-version="remote">Conservar nube</button>';
      return '<div class="sync-conflict-item"><div><strong>' + esc(titles[conflict.collection] || conflict.collection) + ' · ' + esc(conflict.recordId) + '</strong><span>Este dispositivo: ' + esc(syncConflictCaption(conflict.localVersion)) + '</span><span>Nube: ' + esc(syncConflictCaption(conflict.remoteVersion)) + '</span></div><div class="head-actions">' + localAction + remoteAction + '</div></div>';
    }).join('');
    return '<section class="card sync-conflicts-card"><div class="card-head"><div><h2>Ediciones en conflicto</h2><p>' + conflicts.length + ' registros cambiaron en más de un dispositivo desde la última sincronización. Se guardaron ambas versiones para que elijas.</p></div><button type="button" class="btn btn-sm" data-action="export-sync-conflicts">Descargar versiones</button></div><div class="sync-conflict-list">' + rows + '</div>' + (conflicts.length > 30 ? '<p class="modal-note">Se muestran los primeros 30. Descarga el archivo para revisar el resto.</p>' : '') + '</section>';
  }
  function renderSettings() {
    const tabs = [['empresa', 'Empresa'], ['marca', 'Marca'], ['costes', 'Costes Coelca'], ['equipo', 'Equipo'], ['datos', 'Datos y nube']];
    const nav = '<div class="settings-tabs">' + tabs.map(x => '<button class="' + (settingsTab === x[0] ? 'active' : '') + '" data-action="settings-tab" data-tab="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>';
    if (settingsTab === 'marca') return renderBrandSettings(nav);
    if (settingsTab === 'costes') return renderCoelcaCostSettings(nav);
    if (settingsTab === 'empresa') {
      return header('PERSONALIZACIÓN', 'Ajustes', 'Configura los datos de tu negocio y cómo quieres trabajar.') + nav +
        '<section class="card"><div class="card-head"><div><h2>Datos de empresa</h2><p>Se usarán en la aplicación y los informes.</p></div></div><form id="company-form"><div class="fields">' +
        settingsField('name', 'Nombre comercial', data.company.name, 'text', 'full', 'Mi empresa') +
        settingsField('taxId', 'CIF / NIF', data.company.taxId, 'text') +
        settingsField('phone', 'Teléfono', data.company.phone, 'tel') +
        settingsField('email', 'Correo electrónico', data.company.email, 'email') +
        settingsField('owner', 'Tu nombre', data.company.owner, 'text') +
        settingsField('taxRate', 'IGIC por defecto (%)', data.company.taxRate, 'number') +
        settingsField('laborOfficialCost', 'Coste real oficial 1.ª (€/h)', data.company.laborOfficialCost, 'number') +
        settingsField('laborHelperCost', 'Coste real ayudante (€/h)', data.company.laborHelperCost, 'number') +
        '<p class="modal-note full" style="grid-column:1/-1;margin:0">Tipo general en Canarias: 7 %. Ajusta el porcentaje si la operación lleva otro tipo o está exenta.</p>' +
        '<p class="modal-note full" style="grid-column:1/-1;margin:0">El coste horario es solo interno. Si lo dejas vacío, se usa una referencia CYPE orientativa (25,52 €/h para oficial y 23,54 €/h para ayudante), no el coste real de tu empresa.</p>' +
        settingsField('address', 'Dirección', data.company.address, 'text', 'full') +
        '</div><div style="margin-top:14px">' + btn('Guardar empresa', 'save-company', 'btn-primary', ' type="submit"') + '</div></form></section>' +
        '<div style="margin-top:14px">' + card('Cómo se organiza la información', '<div class="list"><div class="row-item"><div class="row-main"><div class="row-title">Lead → cliente</div><div class="row-sub">Convierte un contacto ganado y conserva su historial comercial.</div></div></div><div class="row-item"><div class="row-main"><div class="row-title">Cliente → obras</div><div class="row-sub">Un cliente puede tener varias obras, presupuestos, facturas y tareas.</div></div></div><div class="row-item"><div class="row-main"><div class="row-title">Obra → tareas y costes</div><div class="row-sub">Asigna responsables, fechas, gastos y documentación vinculada.</div></div></div></div>', 'Los datos se guardan primero en este dispositivo.') + '</div>';
    }
    if (settingsTab === 'equipo') {
      const list = data.team.length ? '<div class="list">' + data.team.map(x => row(x.name, [x.role, x.email, x.phone].filter(Boolean).join(' · '), x.active === false ? 'Inactivo' : 'Activo', '<div class="row-actions"><button class="tiny-btn" data-action="edit" data-type="team" data-id="' + esc(x.id) + '">Editar</button><button class="tiny-btn danger" data-action="delete" data-type="team" data-id="' + esc(x.id) + '">Eliminar</button></div>', '', x.id, 'team')).join('') + '</div>' : empty('Añade a tu equipo', 'Después podrás asignar responsables a las obras y tareas.', 'team', 'Añadir persona');
      return header('PERSONAS', 'Ajustes', 'Organiza responsables y asignaciones.') + nav + card('Equipo', list, 'Personas que pueden aparecer como responsables', newBtn('team', 'Añadir persona'));
    }
    const cloudConfig = window.GESTION_CLIENTES_SUPABASE_CONFIG || {};
    let projectRef = '';
    try { projectRef = new URL(cloudConfig.url || '').hostname.split('.')[0]; } catch (_) {}
    const sqlEditorUrl = projectRef ? 'https://supabase.com/dashboard/project/' + encodeURIComponent(projectRef) + '/sql/new' : 'https://supabase.com/dashboard';
    const setupActions = '<div class="cloud-setup-actions"><button type="button" class="btn btn-sm" data-action="cloud-setup">Descargar SQL de Gestión Clientes</button><a class="btn btn-sm" href="' + esc(sqlEditorUrl) + '" target="_blank" rel="noopener">Abrir Editor SQL ↗</a></div>';
    const cloudWarning = cloudProblem ? '<div class="cloud-alert" role="alert"><strong>Hay que revisar la conexión</strong><p>' + esc(cloudProblem) + '</p>' + (cloudSetupRequired ? setupActions : '') + '</div>' : '';
    const cloudSetupHelp = !cloudUser && !cloudProblem ? '<div class="cloud-setup-help"><strong>Prepara esta app en el proyecto compartido</strong><ol><li>Usa el mismo correo y contraseña que en Control Laboral.</li><li>Ejecuta el SQL de Gestión Clientes una vez; crea únicamente sus tablas privadas y recarga la caché del esquema.</li><li>Confirma el correo si Supabase te lo solicita.</li><li>Para enlaces de presupuesto revocables, despliega la Edge Function quote-share siguiendo el README de la app.</li></ol>' + setupActions + '</div>' : '';
    const cloudPanel = '<div class="card"><div class="card-head"><div><h2>Sincronización privada</h2><p>La cuenta sirve en ambas apps; cada una conserva sus datos en una tabla independiente.</p></div><span class="badge ' + (cloudProblem ? 'yellow' : cloudUser ? 'green' : '') + '">' + esc(cloudUser ? cloudUser.email : cloudProblem ? 'Requiere atención' : 'Desconectado') + '</span></div>' + cloudWarning +
      (cloudUser ? '<p class="modal-note">Los cambios se sincronizan en segundo plano cuando hay conexión. Las copias locales siguen disponibles sin internet.</p><div class="head-actions"><button class="btn btn-primary" data-action="cloud-sync">Sincronizar ahora</button><button class="btn" data-action="cloud-logout">Cerrar sesión</button></div>' :
        '<p class="modal-note">El almacenamiento y las copias JSON funcionan sin cuenta. Para sincronizar entre móvil y ordenador, inicia sesión con la misma cuenta en las dos aplicaciones.</p><form id="cloud-form"><div class="fields"><div class="field"><label for="cloud-email">Correo</label><input id="cloud-email" name="email" type="email" value="' + esc(cloudEmailDraft) + '" autocomplete="username" required></div><div class="field"><label for="cloud-password">Contraseña</label><input id="cloud-password" name="password" type="password" autocomplete="current-password" minlength="6" required><span class="hint">El acceso admite la contraseña de 6 caracteres que ya creaste.</span></div></div><div class="head-actions" style="margin-top:12px"><button class="btn btn-primary" type="submit" data-cloud-mode="login">Iniciar sesión</button><button class="btn" type="submit" data-cloud-mode="signup">Crear cuenta</button></div></form>') +
      cloudSetupHelp + '</div>';
    const recoveryAlert = storageRecoveryRequired ? '<div class="cloud-alert" role="alert"><strong>No guardes cambios todavía</strong><p>Los datos locales no se pudieron leer. Se conservaron sin sobrescribirlos. Restaura una copia JSON válida para recuperar el uso normal de la app.</p></div>' : '';
    const cloudReplaceAlert = replaceCloudOnNextSync ? '<div class="cloud-alert" role="status"><strong>Restauración pendiente de sincronizar</strong><p>La próxima sincronización sustituirá la copia de nube con el respaldo que acabas de restaurar.</p></div>' : '';
    const dataPanel = '<div class="card"><div class="card-head"><div><h2>Copias y exportaciones</h2><p>Conserva tus datos o llévalos a otra instalación.</p></div></div>' + recoveryAlert + cloudReplaceAlert + '<div class="head-actions"><button class="btn btn-primary" data-action="backup"' + (storageRecoveryRequired ? ' disabled' : '') + '>Descargar copia JSON</button><button class="btn" data-action="restore">Restaurar copia</button><button class="btn" data-action="export-all"' + (storageRecoveryRequired ? ' disabled' : '') + '>Exportar registros CSV</button><input id="restore-input" type="file" accept="application/json,.json" hidden></div><p class="modal-note" style="margin-top:12px">La copia JSON incluye todos los registros, relaciones, configuración e historial de cobros. Antes de restaurar se descarga una copia del estado actual.</p></div>';
    return header('DATOS', 'Ajustes', 'Copias de seguridad y sincronización en tus dispositivos.') + nav + '<div class="stack">' + renderSyncConflictsPanel() + dataPanel + cloudPanel + card('Almacenamiento', '<div class="row-item"><div class="row-main"><div class="row-title">Datos locales</div><div class="row-sub">' + (storageRecoveryRequired ? 'Recuperación necesaria antes de seguir editando.' : 'Guardados automáticamente en este dispositivo.') + '</div></div><span class="badge ' + (storageRecoveryRequired ? 'yellow' : 'green') + '">' + (storageRecoveryRequired ? 'Revisar' : 'Activo') + '</span></div>', 'Sin conexión disponible') + '</div>';
  }
  function settingsField(name, label, value, type, size, placeholder) {
    return '<div class="field ' + (size || '') + '"><label for="co-' + name + '">' + esc(label) + '</label><input id="co-' + name + '" name="' + name + '" type="' + (type || 'text') + '"' + (type === 'number' ? ' step="0.01" min="0"' : '') + ' value="' + esc(value == null ? '' : value) + '"' + (placeholder ? ' placeholder="' + esc(placeholder) + '"' : '') + '></div>';
  }

  function quoteBreakdown(item) {
    const items = Array.isArray(item.items) ? item.items : [];
    if (!items.length) return '<div class="quote-legacy-note">Este registro todavía no tiene partidas detalladas. Pulsa «Editar» para añadir horas, desplazamientos y materiales.</div>' + quoteSolarSummary(item);
    const rows = items.map(line => '<tr><td>' + esc(line.category || 'Otros') + '</td><td>' + esc(line.description || '') + '</td><td class="numeric">' + esc(num(line.quantity).toLocaleString('es-ES')) + '</td><td>' + esc(line.unit || 'ud') + '</td><td class="numeric">' + esc(money(line.unitPrice)) + '</td><td class="numeric">' + esc(money(quoteLineTotal(line))) + '</td></tr>').join('');
    return '<section class="quote-breakdown"><div class="card-head"><div><h3>Desglose de partidas</h3><p>Mano de obra, desplazamientos, materiales y otros conceptos.</p></div></div><div class="table-wrap"><table><thead><tr><th>Tipo</th><th>Descripción</th><th class="numeric">Cantidad</th><th>Unidad</th><th class="numeric">Precio / unidad</th><th class="numeric">Importe</th></tr></thead><tbody>' + rows + '</tbody><tfoot><tr><th colspan="5">Base imponible</th><th class="numeric">' + esc(money(item.amount)) + '</th></tr><tr><th colspan="5">' + esc(item.taxName || 'IGIC') + ' (' + esc(num(item.taxRate)) + '%)</th><th class="numeric">' + esc(money(taxAmount(item))) + '</th></tr><tr class="quote-total-row"><th colspan="5">TOTAL</th><th class="numeric">' + esc(money(total(item))) + '</th></tr></tfoot></table></div></section>' + quoteSolarSummary(item);
  }

  function quoteMaterialRows(quote) {
    const grouped = new Map();
    (Array.isArray(quote && quote.items) ? quote.items : []).forEach(line => {
      if (!['material', 'materiales', 'suministro', 'suministros'].includes(normalizeSearchText(line.category || ''))) return;
      const description = String(line.description || '').trim();
      const unit = String(line.unit || 'ud').trim() || 'ud';
      const quantity = Math.max(0, num(line.quantity));
      if (!description || !quantity) return;
      const reference = String(line.coelcaReference || line.reference || '').trim();
      const key = [normalizeSearchText(description), normalizeSearchText(unit), reference.toLowerCase()].join('|');
      let row = grouped.get(key);
      if (!row) {
        row = { description, unit, reference, quantity: 0, costTotal: 0, costComplete: true };
        grouped.set(key, row);
      }
      row.quantity += quantity;
      const unitCost = quoteUnitCost(line);
      if (unitCost == null) row.costComplete = false;
      else row.costTotal += quantity * unitCost;
    });
    return Array.from(grouped.values()).map(row => Object.assign(row, {
      quantity: roundMoney(row.quantity),
      unitCost: row.costComplete && row.quantity ? roundMoney(row.costTotal / row.quantity) : null,
      costTotal: row.costComplete ? roundMoney(row.costTotal) : null
    }));
  }

  function quoteMaterialsMarkup(quote) {
    const materials = quoteMaterialRows(quote);
    const work = data.works.find(row => row.id === quote.workId);
    const body = materials.length ? materials.map(row => '<tr><td><strong>' + esc(row.description) + '</strong>' + (row.reference ? '<small class="material-reference">Ref. ' + esc(row.reference) + '</small>' : '') + '</td><td class="numeric">' + esc(row.quantity.toLocaleString('es-ES')) + '</td><td>' + esc(row.unit) + '</td><td class="numeric">' + (row.unitCost == null ? '<span class="muted">Pendiente</span>' : esc(money(row.unitCost))) + '</td><td class="numeric">' + (row.costTotal == null ? '<span class="muted">Pendiente</span>' : esc(money(row.costTotal))) + '</td></tr>').join('') : '<tr><td colspan="5" class="muted">Este presupuesto todavía no contiene partidas de material. Añádelas con la categoría «Material» para generar la lista.</td></tr>';
    const pendingCosts = materials.filter(row => row.costTotal == null).length;
    return '<section class="quote-materials-panel"><div class="card-head"><div><p class="eyebrow">USO INTERNO · APROVISIONAMIENTO</p><h3>Material para preparar o pedir</h3><p>' + esc(work ? work.name : 'Lista del presupuesto') + (materials.length ? ' · ' + materials.length + (materials.length === 1 ? ' partida agrupada' : ' partidas agrupadas') : '') + '</p></div><button type="button" class="btn btn-sm btn-primary" data-action="export-quote-materials" data-id="' + esc(quote.id) + '"' + (materials.length ? '' : ' disabled') + '>Descargar lista CSV</button></div><div class="table-wrap"><table><thead><tr><th>Material / referencia</th><th class="numeric">Cantidad</th><th>Unidad</th><th class="numeric">Coste unitario interno</th><th class="numeric">Coste total interno</th></tr></thead><tbody>' + body + '</tbody></table></div><p class="material-list-note">Esta lista no aparece en el presupuesto del cliente. ' + (pendingCosts ? pendingCosts + (pendingCosts === 1 ? ' partida no tiene coste de compra completo; importa la tarifa de Coelca o completa el coste antes de calcular el margen.' : ' partidas no tienen coste de compra completo; importa la tarifa de Coelca o completa los costes antes de calcular el margen.') : 'Los costes mostrados son internos y proceden de los costes registrados en esta empresa.') + '</p></section>';
  }

  async function exportQuoteMaterials(id) {
    const quote = data.quotes.find(row => row.id === id);
    if (!quote) return;
    const materials = quoteMaterialRows(quote);
    if (!materials.length) return toast('Este presupuesto no tiene materiales para exportar.', 'bad');
    const work = data.works.find(row => row.id === quote.workId);
    const client = data.clients.find(row => row.id === quote.clientId);
    const rows = [
      ['Obra', work && work.name || ''], ['Cliente', client && (client.company || client.name) || ''], ['Presupuesto', quote.number || quote.title || ''],
      [], ['Material', 'Referencia proveedor', 'Cantidad', 'Unidad', 'Coste unitario interno', 'Coste total interno', 'Estado']
    ];
    materials.forEach(row => rows.push([row.description, row.reference, row.quantity, row.unit, row.unitCost == null ? '' : row.unitCost, row.costTotal == null ? '' : row.costTotal, 'Pendiente de preparar/pedir']));
    const csv = '\ufeff' + rows.map(row => row.map(csvEscape).join(';')).join('\r\n');
    const safeWorkName = String(work && work.name || quote.number || quote.title || 'presupuesto').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9-]+/gi, '-').replace(/^-|-$/g, '').slice(0, 60) || 'presupuesto';
    const fileName = 'materiales-' + safeWorkName + '-' + today + '.csv';
    const saved = await download(fileName, csv, 'text/csv;charset=utf-8');
    toast(saved ? 'Lista de ' + materials.length + (materials.length === 1 ? ' material guardada.' : ' materiales guardada.') : 'No se pudo guardar la lista de materiales.', saved ? 'good' : 'bad');
  }

  function documentBrandMarkup(type, item) {
    const brand = normalizeBranding(data.company.branding);
    const image = brand.logoData || brandIconDataUrl(brand);
    const title = type === 'invoice' ? 'Factura' : 'Presupuesto';
    const details = [data.company.taxId, data.company.phone, data.company.email, data.company.address].filter(Boolean).join(' · ');
    return '<header class="document-brandline" style="--document-brand:' + brand.primaryColor + ';--document-brand-secondary:' + brand.secondaryColor + '"><div class="document-brand-lockup"><span class="document-brand-mark" data-logo-background="' + esc(brand.logoBackground) + '"><img src="' + image + '" alt=""></span><span><strong>' + esc(data.company.name || brand.appName) + '</strong><small>' + esc(brand.tagline || brand.appName) + '</small></span></div><div class="document-company-contact">' + esc(details) + '</div><div class="document-number"><small>' + title + '</small><strong>' + esc(item.number || item.title || '') + '</strong></div></header>';
  }

  function quoteSolarSummary(quote) {
    const work = data.works.find(row => row.id === quote.workId);
    const result = work && work.solarStudy && work.solarStudy.result;
    if (!result || !Array.isArray(result.monthly) || !result.monthly.length) return '';
    const solarConfig = work.solarStudy.config || result.config || {};
    const approximateSolarLocation = /approx|localidad|cercano/i.test([solarConfig.locationSource, solarConfig.locationQuality].join(' '));
    const left = result.monthly.slice(0, 6);
    const right = result.monthly.slice(6, 12);
    const monthRows = Array.from({ length: Math.max(left.length, right.length) }, (_, index) => {
      const a = left[index];
      const b = right[index];
      return '<tr><td>' + esc(a ? monthName(a.month) : '') + '</td><td class="numeric">' + esc(a ? solarNumber(a.energyKwh) + ' kWh' : '') + '</td><td>' + esc(b ? monthName(b.month) : '') + '</td><td class="numeric">' + esc(b ? solarNumber(b.energyKwh) + ' kWh' : '') + '</td></tr>';
    }).join('');
    return '<section class="quote-solar-summary"><div class="card-head"><div><p class="eyebrow">ANÁLISIS DE LA OBRA</p><h3>Producción solar estimada · PVGIS</h3><p>Resultado calculado para esta ubicación con el sistema descrito.</p></div><span class="badge">PVGIS 5.3</span></div><div class="solar-quote-stats"><div><span>Producción anual</span><strong>' + esc(solarNumber(result.annualKwh)) + ' kWh</strong></div><div><span>Rendimiento</span><strong>' + esc(solarNumber(result.specificYield)) + ' kWh/kWp</strong></div><div><span>Potencia instalada</span><strong>' + esc(solarNumber(solarConfig.peakPower || result.config && result.config.peakPower)) + ' kWp</strong></div><div><span>Radiación anual</span><strong>' + esc(solarNumber(result.annualIrradiation)) + ' kWh/m²</strong></div></div><div class="table-wrap solar-month-table"><table><thead><tr><th>Mes</th><th class="numeric">Producción</th><th>Mes</th><th class="numeric">Producción</th></tr></thead><tbody>' + monthRows + '</tbody></table></div><p class="solar-source-note">Fuente: PVGIS 5.3, Comisión Europea (JRC), ubicación ' + esc(solarNumber(result.latitude)) + ', ' + esc(solarNumber(result.longitude)) + '. Producción media estimada; el resultado final depende de sombras, instalación y consumo real.</p>' + (approximateSolarLocation ? '<p class="solar-location-warning"><strong>Ubicación aproximada:</strong> ' + esc(solarConfig.locationQuality || 'el punto no coincide necesariamente con el tejado') + '. Revisa el punto en GRAFCAN antes de usar esta estimación.</p>' : '') + '</section>';
  }

  function solarNumber(value) {
    const n = Number(value);
    return Number.isFinite(n) ? new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }).format(n) : '—';
  }
  function monthName(month) {
    const value = Number(month);
    return Number.isInteger(value) && value >= 1 && value <= 12 ? new Date(2000, value - 1, 1).toLocaleDateString('es-ES', { month: 'short' }) : '—';
  }

  function quotePortalPayload(quote) {
    const client = data.clients.find(row => row.id === quote.clientId);
    const work = data.works.find(row => row.id === quote.workId);
    const study = work && work.solarStudy && work.solarStudy.result;
    const brand = normalizeBranding(data.company.branding);
    return {
      version: 1,
      company: { name: data.company.name || 'Nuestra empresa', phone: data.company.phone || '', email: data.company.email || '', brand: { appName: brand.appName, primaryColor: brand.primaryColor, secondaryColor: brand.secondaryColor, monogram: brand.monogram, iconShape: brand.iconShape } },
      clientName: client && (client.name || client.company) || '',
      quote: { title: quote.title || 'Propuesta de trabajo', number: quote.number || '', date: quote.date || '', validUntil: quote.validUntil || '', taxName: quote.taxName || 'IGIC', taxRate: num(quote.taxRate), amount: num(quote.amount), total: total(quote), clientTerms: quote.clientTerms || '', items: (Array.isArray(quote.items) ? quote.items : []).map(line => ({ category: line.category || 'Otros', description: CORE.customerMaterialDescription(line.customerDescription || line.description) || line.category || 'Partida', quantity: num(line.quantity), unit: line.unit || 'ud', unitPrice: num(line.unitPrice), amount: quoteLineTotal(line) })) },
      solar: study ? { annualKwh: num(study.annualKwh), specificYield: num(study.specificYield), annualIrradiation: num(study.annualIrradiation), peakPower: num(study.config && study.config.peakPower), monthly: (study.monthly || []).map(row => ({ month: num(row.month), energyKwh: num(row.energyKwh) })) } : null
    };
  }

  function quotePortalUrl(token, language) {
    const url = new URL(CLIENT_PORTAL_BASE_URL);
    url.searchParams.set('lang', ['en', 'de'].includes(language) ? language : 'es');
    url.searchParams.set('share', String(token || ''));
    return url.href;
  }

  function quoteShareText(quote, link, language) {
    const client = data.clients.find(row => row.id === quote.clientId);
    const name = client && (client.name || client.company);
    if (language === 'en') return 'Hello' + (name ? ' ' + name : '') + ', here is our proposal “' + (quote.title || 'Work proposal') + '”: ' + link;
    if (language === 'de') return 'Guten Tag' + (name ? ' ' + name : '') + ', hier ist unser Angebot „' + (quote.title || 'Arbeitsangebot') + '“: ' + link;
    return 'Hola' + (name ? ' ' + name : '') + ', te comparto el presupuesto «' + (quote.title || 'propuesta de trabajo') + '»: ' + link;
  }

  function updateQuoteShareModal(language) {
    const root = $('#modal-root');
    const quoteId = $('.quote-share-modal', root) && $('.quote-share-modal', root).dataset.quoteId;
    const quote = quoteId && data.quotes.find(row => row.id === quoteId);
    if (!quote) return;
    const link = root.dataset.shareUrl || '';
    const message = link ? quoteShareText(quote, link, language) : '';
    const client = data.clients.find(row => row.id === quote.clientId);
    const phone = client && client.phone ? phoneDigits(client.phone) : '';
    const whatsapp = 'https://wa.me/' + (phone.length >= 11 ? phone : '') + '?text=' + encodeURIComponent(message);
    const subject = (language === 'en' ? 'Proposal · ' : language === 'de' ? 'Angebot · ' : 'Presupuesto · ') + (quote.number || quote.title || 'Gestión Clientes');
    const email = (client && client.email ? client.email : '') + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(message);
    const input = $('#portal-share-url', root);
    const preview = $('#portal-share-preview', root);
    const whatsappLink = $('#portal-share-whatsapp', root);
    const emailLink = $('#portal-share-email', root);
    if (input) input.value = link;
    if (preview) { preview.href = link || '#'; preview.hidden = !link; }
    if (whatsappLink) { whatsappLink.href = link ? whatsapp : '#'; whatsappLink.hidden = !link; }
    if (emailLink) { emailLink.href = link ? 'mailto:' + email : '#'; emailLink.hidden = !link; }
    const copyButton = $('[data-action="copy-quote-link"]', root);
    if (copyButton) copyButton.disabled = !link;
    const status = $('#quote-share-status', root);
    if (status) status.textContent = !cloudUser ? 'Inicia sesión en la sincronización privada para crear y revocar enlaces.' : link ? 'Enlace seguro creado. Caduca en 90 días y puedes revocarlo desde esta ficha.' : 'Crea un enlace individual. Las notas internas y los costes de compra no se comparten.';
  }

  function renderQuoteShareRecords(quote) {
    const shares = Array.isArray(quote.secureShares) ? quote.secureShares : [];
    if (!shares.length) return '<p class="modal-note">Aún no hay enlaces creados para este presupuesto.</p>';
    return '<div class="quote-share-record-list">' + shares.slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).map(share => {
      const revoked = !!share.revokedAt;
      const expired = !!share.expiresAt && new Date(share.expiresAt).getTime() <= Date.now();
      const state = revoked ? 'Revocado' : expired ? 'Caducado' : 'Activo · vence ' + dateFmt(String(share.expiresAt || '').slice(0, 10));
      return '<div class="quote-share-record"><span><strong>' + esc(state) + '</strong><small>Creado ' + esc(dateFmt(String(share.createdAt || '').slice(0, 10))) + '</small></span>' + (!revoked && !expired ? '<button type="button" class="tiny-btn danger" data-action="revoke-quote-link" data-id="' + esc(share.id) + '" data-quote-id="' + esc(quote.id) + '">Revocar</button>' : '') + '</div>';
    }).join('') + '</div>';
  }

  function quoteReview(item) {
    const lines = quoteItemsForForm(item);
    const descriptions = new Set();
    const issues = [];
    lines.forEach((line, i) => {
      const description = String(line.description || '').trim();
      const name = normalizeSearchText(description);
      const prefix = 'Partida ' + (i + 1) + (description ? ' · ' + description : '');
      if (!description || !(num(line.quantity) > 0) || parsedNumber(line.unitPrice) == null) issues.push(prefix + ': faltan datos.');
      else if (num(line.unitPrice) === 0) issues.push(prefix + ': precio a cero.');
      if (name && descriptions.has(name)) issues.push(prefix + ': descripción repetida.');
      if (name) descriptions.add(name);
    });
    if (lines.length > 1 && lines.some(line => /llave en mano/i.test(line.description || ''))) {
      issues.push('Hay un kit llave en mano con otras partidas. Comprueba si sus trabajos ya están incluidos.');
    }
    return issues;
  }

  function confirmQuoteReview(item) {
    const issues = quoteReview(item);
    return !issues.length || confirm('Revisa estas partidas antes de continuar:\n\n' + issues.join('\n') + '\n\n¿Continuar con estos importes?');
  }

  function quoteSnapshot(item) {
    const snapshot = Object.fromEntries(FIELDS.quote.map(([key]) => [key, item[key]]));
    return clone({ ...snapshot, amount: item.amount, items: quoteItemsForForm(item) });
  }

  function quoteRevisionMarkup(quote) {
    const revisions = Array.isArray(quote.revisions) ? quote.revisions.filter(revision => typeof revision?.at === 'string' && Array.isArray(revision.snapshot?.items)) : [];
    const current = quoteItemsForForm(quote);
    return '<section class="context-panel quote-internal"><h3>Revisiones del presupuesto</h3>' + (revisions.length ? revisions.map(revision => {
      const lines = revision.snapshot.items;
      const row = line => line ? [line.description, line.quantity + ' ' + line.unit, money(line.unitPrice)].join(' · ') : '—';
      const differences = Array.from({ length: Math.max(lines.length, current.length) }, (_, i) => [row(lines[i]), row(current[i])])
        .filter(([before, after]) => before !== after).map(([before, after]) => '<li>' + esc(before) + ' → ' + esc(after) + '</li>').join('');
      return '<details><summary>' + esc(dateFmt(revision.at.slice(0, 10))) + ' · ' + money(quoteBase(lines)) + ' de base</summary>' +
        (differences ? '<ul>' + differences + '</ul>' : '<p>Las partidas coinciden con la versión actual.</p>') +
        '<button class="btn btn-sm" type="button" data-action="quote-restore-revision" data-id="' + esc(quote.id) + '" data-index="' + quote.revisions.indexOf(revision) + '">Revisar para recuperar</button></details>';
    }).join('') : '<p>Las revisiones se guardan al modificar el presupuesto.</p>') + '</section>';
  }

  function quoteActualCostMarkup(quote) {
    if (!quote.workId) return '';
    const expenses = data.expenses.filter(expense => expense.workId === quote.workId);
    const base = quoteBase(quoteItemsForForm(quote));
    const categories = new Map();
    for (const expense of expenses) {
      const category = expense.category || 'Otros';
      categories.set(category, (categories.get(category) || 0) + num(expense.amount));
    }
    const actual = [...categories.values()].reduce((sum, amount) => sum + amount, 0);
    return '<section class="context-panel quote-internal"><h3>Presupuesto y gastos de la obra</h3>' +
      '<p>Base de este presupuesto: <strong>' + money(base) + '</strong>. Los gastos corresponden a toda la obra vinculada.</p>' +
      (expenses.length ? '<ul>' + [...categories].map(([label, amount]) => '<li>' + esc(label) + ' · ' + money(amount) + '</li>').join('') +
      '</ul><p>Gastos registrados: <strong>' + money(actual) + '</strong> · Diferencia sobre la base: <strong>' + money(base - actual) + '</strong></p>' :
      '<p>Todavía no hay gastos registrados para esta obra.</p>') + '</section>';
  }

  function openQuoteShare(quoteId) {
    const quote = data.quotes.find(row => row.id === quoteId);
    if (!quote) return toast('No se encontró el presupuesto para compartir.', 'bad');
    const client = data.clients.find(row => row.id === quote.clientId);
    const modal = '<div class="modal-backdrop" data-action="backdrop"><section class="modal quote-share-modal" data-quote-id="' + esc(quoteId) + '" role="dialog" aria-modal="true" aria-labelledby="quote-share-title"><div class="modal-head"><h2 id="quote-share-title">Compartir propuesta con el cliente</h2><button type="button" class="close-btn" data-action="close-modal" aria-label="Cerrar">×</button></div><div class="modal-body"><div class="share-proposal-intro"><span class="share-proposal-icon">▤</span><div><strong>' + esc(quote.title || 'Propuesta de trabajo') + '</strong><p>' + esc((client && (client.name || client.company) || 'Cliente') + (quote.number ? ' · ' + quote.number : '') + ' · Total ' + money(total(quote))) + '</p></div></div><div class="field"><label for="portal-share-language">Idioma inicial</label><select id="portal-share-language"><option value="es" selected>Español</option><option value="en">English</option><option value="de">Deutsch</option></select></div><p class="share-link-note">El enlace seguro muestra solo la propuesta y los datos de contacto de tu empresa. No incluye notas internas ni costes. Caduca en 90 días y puedes revocarlo cuando quieras. Necesitas iniciar sesión y tener activada la función privada de Supabase.</p><div class="field share-link-field"><label for="portal-share-url">Enlace de la propuesta</label><input id="portal-share-url" type="url" readonly placeholder="Crea un enlace seguro para compartir"></div><div class="share-proposal-actions"><button type="button" class="btn btn-primary" data-action="create-quote-link">Crear enlace seguro · 90 días</button><button type="button" class="btn" data-action="copy-quote-link" disabled>Copiar enlace</button><a class="btn" id="portal-share-preview" href="#" target="_blank" rel="noopener" hidden>Vista previa</a><a class="btn" id="portal-share-whatsapp" href="#" target="_blank" rel="noopener" hidden>Preparar WhatsApp</a><a class="btn" id="portal-share-email" href="#" hidden>Preparar correo</a></div><p class="modal-note" id="quote-share-status"></p><div class="quote-share-existing"><h3>Enlaces de este presupuesto</h3>' + renderQuoteShareRecords(quote) + '</div><p class="modal-note">WhatsApp y correo se preparan para que revises el mensaje y lo envíes tú. No se envía nada automáticamente.</p></div></section></div>';
    $('#modal-root').innerHTML = modal;
    updateQuoteShareModal('es');
  }

  async function createQuoteShare() {
    const root = $('.quote-share-modal', $('#modal-root'));
    const quote = root && data.quotes.find(row => row.id === root.dataset.quoteId);
    if (!quote) return;
    if (!supa || !cloudUser) return toast('Inicia sesión en la sincronización privada para crear un enlace revocable.', 'bad');
    if (!canUseCloudData(cloudUser)) return toast(accountMismatch, 'bad');
    const button = $('[data-action="create-quote-link"]', root);
    if (button) { button.disabled = true; button.textContent = 'Creando enlace…'; }
    try {
      const response = await supa.functions.invoke('quote-share', { body: { action: 'create', quoteId: quote.id, payload: quotePortalPayload(quote), expiresInDays: 90 } });
      if (response.error) throw response.error;
      const result = response.data || {};
      if (!result.token || !result.id || !result.expiresAt) throw new Error('La función no devolvió un enlace completo.');
      const share = { id: result.id, createdAt: nowIso(), expiresAt: result.expiresAt, revokedAt: '' };
      const saved = commitChange(() => { quote.secureShares = (quote.secureShares || []).concat(share); quote.updatedAt = nowIso(); });
      if (!saved) {
        await supa.functions.invoke('quote-share', { body: { action: 'revoke', shareId: result.id } });
        return;
      }
      const language = ($('#portal-share-language', root) || {}).value || 'es';
      root.dataset.shareUrl = quotePortalUrl(result.token, language);
      const list = $('.quote-share-existing', root);
      if (list) list.innerHTML = '<h3>Enlaces de este presupuesto</h3>' + renderQuoteShareRecords(quote);
      updateQuoteShareModal(language);
      toast('Enlace seguro creado. Caduca el ' + dateFmt(String(result.expiresAt).slice(0, 10)) + '.', 'good');
    } catch (error) {
      console.error('No se pudo crear el enlace seguro.', error);
      toast('No se pudo crear el enlace revocable. Comprueba que la migración y la función quote-share estén instaladas en Supabase.', 'bad');
    } finally {
      const currentButton = $('[data-action="create-quote-link"]', $('#modal-root'));
      if (currentButton) { currentButton.disabled = false; currentButton.textContent = 'Crear enlace seguro · 90 días'; }
    }
  }

  async function revokeQuoteShare(quoteId, shareId) {
    if (!supa || !cloudUser) return toast('Inicia sesión para revocar este enlace.', 'bad');
    if (!canUseCloudData(cloudUser)) return toast(accountMismatch, 'bad');
    const quote = data.quotes.find(row => row.id === quoteId);
    const share = quote && (quote.secureShares || []).find(row => row.id === shareId);
    if (!share || !confirm('El enlace dejará de mostrar el presupuesto. ¿Revocarlo ahora?')) return;
    try {
      const response = await supa.functions.invoke('quote-share', { body: { action: 'revoke', shareId } });
      if (response.error) throw response.error;
      if (!commitChange(() => { share.revokedAt = nowIso(); quote.updatedAt = nowIso(); })) return;
      const root = $('.quote-share-modal', $('#modal-root'));
      const list = $('.quote-share-existing', root);
      if (list) list.innerHTML = '<h3>Enlaces de este presupuesto</h3>' + renderQuoteShareRecords(quote);
      toast('Enlace revocado.', 'good');
    } catch (error) {
      console.error('No se pudo revocar el enlace.', error);
      toast('No se pudo revocar el enlace. Comprueba la conexión y la función quote-share.', 'bad');
    }
  }

  async function copyQuoteLink() {
    const input = $('#portal-share-url');
    if (!input) return;
    input.focus();
    input.select();
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(input.value);
      else if (!document.execCommand('copy')) throw new Error('No se pudo acceder al portapapeles.');
      toast('Enlace de la propuesta copiado.', 'good');
    } catch (_) {
      toast('Selecciona el enlace y cópialo para compartirlo.', 'bad');
    }
  }

  function quickAction(label, type, context, description) {
    const item = context.item;
    const contextType = context.type;
    const clientId = contextType === 'client' ? item.id : (item.clientId || '');
    const workId = contextType === 'work' ? item.id : (item.workId || '');
    const leadId = contextType === 'lead' ? item.id : '';
    const icons = { work: '▦', quote: '▤', task: '☷', event: '◷', expense: '€', document: '↗' };
    return '<button type="button" class="quick-action" data-action="quick-new" data-type="' + type + '" data-client-id="' + esc(clientId) + '" data-work-id="' + esc(workId) + '" data-lead-id="' + esc(leadId) + '"><span class="quick-action-icon">' + (icons[type] || '＋') + '</span><span class="quick-action-copy"><strong>' + esc(label) + '</strong><small>' + esc(description) + '</small></span><span class="quick-action-arrow">＋</span></button>';
  }

  function renderLocationPanel(type, item) {
    const isWork = type === 'work';
    const isClient = type === 'client';
    const isLead = type === 'lead';
    const isVisit = type === 'event' && item.kind === 'Visita de obra';
    if (!isWork && !isClient && !isLead && !isVisit) return '';
    const relatedWork = isWork ? item : (isClient || isLead) ? null : data.works.find(work => work.id === item.workId);
    const clientId = isClient ? item.id : item.clientId || (relatedWork && relatedWork.clientId) || '';
    const client = isLead ? item : data.clients.find(record => record.id === clientId);
    const address = siteAddress(item, relatedWork, client);
    const island = siteIsland(item, relatedWork, client);
    const coords = siteCoordinates(item) || siteCoordinates(relatedWork) || siteCoordinates(client);
    const mapRecord = coords ? { latitude: coords[0], longitude: coords[1] } : null;
    const destination = address || (island ? 'Centro de ' + island : 'Canarias');
    const message = isVisit
      ? 'Hola ' + (client && (client.name || client.company) || 'buenos días') + ', te confirmo la visita ' + (item.title ? '«' + item.title + '» ' : '') + 'para ' + dateFmt(item.date) + (item.time ? ' a las ' + item.time : '') + (address ? ' en ' + address : '') + '. · ' + (data.company.name || 'Tu empresa')
      : isLead ? 'Hola ' + (item.name || item.company || 'buenos días') + ', te escribo de ' + (data.company.name || 'nuestra empresa') + ' para coordinar una visita' + (address ? ' en ' + address : '') + '. ¿Qué día te viene bien?' : clientArrivalMessage(client, relatedWork || (isWork ? item : null), address);
    const directionsLabel = isClient ? 'Ir a la dirección' : '↗ Cómo llegar';
    const notifyLabel = isVisit ? 'Confirmar visita' : isClient ? 'Avisar al cliente' : isLead ? 'Contactar por WhatsApp' : 'Avisar que voy';
    const whatsappLink = client && whatsappUrl(client.phone, message);
    const activityType = isVisit ? (relatedWork ? 'work' : 'client') : type;
    const activityId = isVisit ? (relatedWork ? relatedWork.id : clientId) : item.id;
    const logNotice = whatsappLink && activityId
      ? '<button type="button" class="btn btn-sm" data-action="log-whatsapp-notice" data-type="' + esc(activityType) + '" data-id="' + esc(activityId) + '" data-message="' + esc(message) + '">Marcar WhatsApp como enviado</button>' : '';
    const editAddress = '<button type="button" class="btn btn-sm" data-action="edit-location" data-type="' + esc(type) + '" data-id="' + esc(item.id) + '">' + (item.address ? 'Cambiar dirección' : 'Añadir dirección') + '</button>';
    const mapActions = '<div class="location-actions">' + editAddress + (address || coords ? '<a class="btn btn-primary btn-sm" href="' + esc(directionsUrl(mapRecord, address, island)) + '" target="_blank" rel="noopener">' + directionsLabel + '</a>' : '<span class="muted small">Añade la dirección o las coordenadas para abrir una ruta.</span>') + '<a class="btn btn-sm" href="' + esc(grafcanViewerUrl(mapRecord, island)) + '" target="_blank" rel="noopener">Abrir GRAFCAN ↗</a>' + (client && client.phone ? '<a class="btn btn-sm" href="tel:' + esc(client.phone.replace(/[^\d+]/g, '')) + '">Llamar</a>' : '') + (whatsappLink ? '<a class="btn btn-sm" href="' + esc(whatsappLink) + '" target="_blank" rel="noopener">' + esc(isLead ? notifyLabel : notifyLabel + ' por WhatsApp') + '</a>' : '') + logNotice + (client && client.email ? '<a class="btn btn-sm" href="mailto:' + esc(client.email) + '?subject=' + encodeURIComponent(isVisit ? 'Visita · ' + (item.title || destination) : isLead ? 'Coordinar visita · ' + (item.company || item.name || destination) : 'Llegada · ' + (item.name || destination)) + '&body=' + encodeURIComponent(message) + '">Correo</a>' : '') + '</div>';
    const locationText = [address, island, coords ? coords[0].toFixed(6) + ', ' + coords[1].toFixed(6) : ''].filter(Boolean).join(' · ');
    const note = coords ? 'Punto guardado en la ficha.' : island ? 'Mapa centrado en ' + island + '. Guarda las coordenadas para fijar el punto exacto.' : 'Completa la dirección o la isla para localizar el sitio.';
    const editContact = isWork && client
      ? '<button type="button" class="btn btn-sm" data-action="edit-work-contact" data-id="' + esc(client.id) + '" data-work-id="' + esc(item.id) + '">Editar datos del cliente</button>' : '';
    const mapEmbed = window.AndroidBridge
      ? '<p class="location-map-note">En Android, abre GRAFCAN con el botón superior para mantener protegidos los datos de la aplicación.</p>'
      : '<iframe class="grafcan-frame" src="' + esc(grafcanViewerUrl(mapRecord, island)) + '" title="Mapa de GRAFCAN · ' + esc(destination) + '" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>';
    return '<section class="location-panel"><div class="location-panel-head"><div><p class="eyebrow">UBICACIÓN Y CONTACTO</p><h3>' + esc(destination) + '</h3><p>' + esc(locationText || note) + '</p></div>' + (client ? '<span class="badge">' + esc(client.company || client.name || 'Cliente') + '</span>' : '') + '</div>' + mapActions + (editContact ? '<div class="location-actions">' + editContact + '</div>' : '') + mapEmbed + '<p class="location-note">' + esc(note) + ' Los enlaces de ruta y aviso se abren en la aplicación correspondiente; el WhatsApp queda preparado para que lo revises y lo envíes.' + '</p></section>';
  }

  function renderSolarStudyPanel(work, workId) {
    const study = work.solarStudy || {};
    const result = study.result || null;
    const config = study.config || (result && result.config) || {};
    const client = data.clients.find(row => row.id === work.clientId);
    const island = siteIsland(work, null, client);
    const savedAt = result && result.generatedAt ? dateFmt(result.generatedAt) : '';
    const configPending = result && config.updatedAt && result.generatedAt && config.updatedAt > result.generatedAt;
    const months = result && Array.isArray(result.monthly) ? result.monthly : [];
    const maxMonth = Math.max(1, ...months.map(month => num(month.energyKwh)));
    const chart = months.map(month => {
      const height = Math.max(6, Math.min(100, Math.round(num(month.energyKwh) / maxMonth * 100)));
      return '<div class="solar-month"><div class="solar-bar-track"><i style="height:' + height + '%"></i></div><strong>' + esc(solarNumber(month.energyKwh)) + '</strong><small>' + esc(monthName(month.month)) + '</small></div>';
    }).join('');
    const resultBody = result ? '<div class="solar-stats"><div class="solar-stat solar-stat-primary"><span>Producción anual estimada</span><strong>' + esc(solarNumber(result.annualKwh)) + ' <small>kWh/año</small></strong></div><div class="solar-stat"><span>Rendimiento específico</span><strong>' + esc(solarNumber(result.specificYield)) + ' <small>kWh/kWp</small></strong></div><div class="solar-stat"><span>Radiación en los módulos</span><strong>' + esc(solarNumber(result.annualIrradiation)) + ' <small>kWh/m²/año</small></strong></div></div><div class="solar-chart-head"><strong>Producción media por mes</strong><span>Guardado ' + esc(savedAt) + '</span></div><div class="solar-chart" aria-label="Producción solar media mensual en kWh">' + chart + '</div><div class="solar-result-meta"><span>' + esc(solarNumber(result.config && result.config.peakPower)) + ' kWp instalados</span><span>Inclinación ' + esc(solarNumber(result.config && result.config.tilt)) + '°</span><span>Orientación ' + esc(solarNumber(result.config && result.config.azimuth)) + '°</span><span>Datos ' + esc(result.radiationDatabase || 'PVGIS') + '</span></div>' + (configPending ? '<p class="solar-pending-note">Has cambiado la configuración. El gráfico sigue mostrando el último resultado importado; vuelve a calcular e importa el nuevo archivo para actualizarlo.</p>' : '') : '<div class="solar-empty"><strong>Estudio solar aún sin calcular</strong><p>Configura potencia, orientación y ubicación para obtener la producción mensual estimada de esta obra.</p></div>';
    const actions = '<div class="solar-actions"><button type="button" class="btn btn-primary btn-sm" data-action="solar-config" data-id="' + esc(workId) + '">' + (config ? 'Editar parámetros' : 'Preparar estudio solar') + '</button>' + (siteCoordinates(config) ? '<button type="button" class="btn btn-sm" data-action="solar-download" data-id="' + esc(workId) + '">Descargar resultado PVGIS</button>' : '') + '<label class="btn btn-sm solar-import-label">Importar resultado JSON<input class="solar-import-input" type="file" accept=".json,application/json" data-solar-import data-work-id="' + esc(workId) + '"></label></div>';
    const coordinates = siteCoordinates(result || config);
    const location = coordinates ? coordinates[0].toFixed(5) + ', ' + coordinates[1].toFixed(5) : (work.address || (client && client.address) || island || 'Ubicación por definir');
    return '<section class="solar-study-panel"><div class="solar-panel-head"><div><p class="eyebrow">ENERGÍA · ANÁLISIS DE PROYECTO</p><h3>Estudio solar de la obra</h3><p>Producción estimada por ubicación con la base de radiación PVGIS 5.3 de la Comisión Europea.</p></div><span class="badge">PVGIS 5.3</span></div><div class="solar-location-line"><span>⌖</span><span>' + esc(location) + '</span><span>' + esc(island) + '</span></div>' + resultBody + actions + '<p class="solar-source-note">El estudio usa la potencia, orientación, inclinación y pérdidas indicadas. La producción es una estimación del sistema y no sustituye la comprobación técnica de sombras ni el perfil de consumo.</p></section>';
  }

  function coordinatesFromGeocoder(record) {
    const latitude = Number(record && (record.lat != null ? record.lat : record.latitude != null ? record.latitude : record.LATITUD_WGS84_4326));
    const longitude = Number(record && (record.lng != null ? record.lng : record.lon != null ? record.lon : record.longitude != null ? record.longitude : record.LONGITUD_WGS84_4326));
    if (Number.isFinite(latitude) && Number.isFinite(longitude) && latitude !== 0 && longitude !== 0 && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) return [latitude, longitude];
    const rawGeometry = record && (record.geom || record.geometry);
    if (rawGeometry && typeof rawGeometry === 'object') {
      const pairs = [];
      const collect = value => {
        if (!Array.isArray(value)) return;
        if (value.length >= 2 && Number.isFinite(Number(value[0])) && Number.isFinite(Number(value[1]))) pairs.push([Number(value[0]), Number(value[1])]);
        else value.forEach(collect);
      };
      collect(rawGeometry.coordinates || rawGeometry);
      if (pairs.length) {
        const lon = pairs.reduce((sum, pair) => sum + pair[0], 0) / pairs.length;
        const lat = pairs.reduce((sum, pair) => sum + pair[1], 0) / pairs.length;
        if (lat !== 0 && lon !== 0 && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return [lat, lon];
      }
    }
    const geometry = String(rawGeometry || '');
    const point = geometry.match(/POINT\s*\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*\)/i);
    if (point) return [Number(point[2]), Number(point[1])];
    const pairs = Array.from(geometry.matchAll(/(-?[\d.]+)\s+(-?[\d.]+)/g)).map(match => [Number(match[1]), Number(match[2])]).filter(pair => pair.every(Number.isFinite));
    if (!pairs.length) return null;
    const longitudeAvg = pairs.reduce((sum, pair) => sum + pair[0], 0) / pairs.length;
    const latitudeAvg = pairs.reduce((sum, pair) => sum + pair[1], 0) / pairs.length;
    return latitudeAvg !== 0 && longitudeAvg !== 0 && Math.abs(latitudeAvg) <= 90 && Math.abs(longitudeAvg) <= 180 ? [latitudeAvg, longitudeAvg] : null;
  }
  async function fetchGeocoderJson(url) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 4500) : null;
    try {
      const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: controller && controller.signal });
      if (!response.ok || response.status === 204) return null;
      return await response.json().catch(() => null);
    } catch (_) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  async function geocodeWithCanaryStats(address, island) {
    const rawAddress = String(address || '').trim();
    if (!rawAddress && !island) return null;
    const center = ISLAND_CENTERS[island];
    const queries = Array.from(new Set([
      [rawAddress, island, 'Canarias, España'].filter(Boolean).join(', '),
      [rawAddress, 'Canarias, España'].filter(Boolean).join(', '),
      [rawAddress, island].filter(Boolean).join(', ')
    ].filter(Boolean)));
    const responses = await Promise.all(queries.map(async textValue => {
      const params = new URLSearchParams({
        text: textValue, size: '8', 'boundary.country': 'ESP',
        'boundary.rect.min_lon': '-18.7', 'boundary.rect.min_lat': '26.5',
        'boundary.rect.max_lon': '-12.0', 'boundary.rect.max_lat': '30.2'
      });
      if (center) {
        params.set('focus.point.lon', String(center[1]));
        params.set('focus.point.lat', String(center[0]));
      }
      return await fetchGeocoderJson(CANARIAS_GEOCODER_URL + '?' + params.toString());
    }));
    const features = responses.flatMap(response => response && Array.isArray(response.features) ? response.features : []);
    const province = ['Tenerife', 'La Palma', 'La Gomera', 'El Hierro'].includes(island) ? 'santa cruz de tenerife' : ['Gran Canaria', 'Lanzarote', 'Fuerteventura', 'La Graciosa'].includes(island) ? 'las palmas' : '';
    const matches = features.map(feature => {
      const props = feature && feature.properties || {};
      const geometry = feature && feature.geometry || {};
      const longitude = Number(geometry.coordinates && geometry.coordinates[0]);
      const latitude = Number(geometry.coordinates && geometry.coordinates[1]);
      const macroregion = normalizeSearchText(props.macroregion || '');
      const region = normalizeSearchText(props.region || props.county || '');
      const inCanaryBounds = Number.isFinite(latitude) && Number.isFinite(longitude) && latitude >= 26.5 && latitude <= 30.2 && longitude >= -18.7 && longitude <= -12.0;
      const hasCanaryRegion = macroregion.includes('canarias') || inCanaryBounds;
      if (!inCanaryBounds || !hasCanaryRegion || (province && region && !region.includes(province) && !normalizeSearchText(props.label || '').includes(normalizeSearchText(island)))) return null;
      if (center && Math.hypot((latitude - center[0]) * 111, (longitude - center[1]) * 102) > ({ 'Gran Canaria': 75, Tenerife: 80, Lanzarote: 45, Fuerteventura: 75, 'La Palma': 45, 'La Gomera': 35, 'El Hierro': 25, 'La Graciosa': 15 }[island] || 100)) return null;
      const confidence = Number(props.confidence) || 0;
      const accuracy = normalizeSearchText(props.accuracy || '');
      const matchType = normalizeSearchText(props.match_type || '');
      const score = confidence + (accuracy === 'point' ? 1 : 0) + (matchType === 'exact' ? 2 : 0);
      return { coords: [latitude, longitude], label: props.label || props.name || rawAddress || island, confidence, accuracy, matchType, score };
    }).filter(Boolean).sort((a, b) => b.score - a.score);
    const best = matches[0];
    if (!best || best.confidence < 0.25) return null;
    const precise = best.accuracy === 'point' && (best.matchType === 'exact' || best.confidence >= 0.8);
    return {
      coords: best.coords,
      label: best.label,
      quality: precise ? 'punto de dirección localizado (precisión orientativa)' : 'localidad aproximada',
      source: precise ? 'address' : 'address-approx-locality'
    };
  }
  async function geocodeCanaryAddress(address, island) {
    const rawAddress = String(address || '').replace(/\s+/g, ' ').trim();
    if (!rawAddress) throw new Error('La obra o su cliente no tiene una dirección para buscar.');
    const inferredIsland = inferCanaryIsland(rawAddress, island);
    const cleanAddress = rawAddress
      .replace(/\b(?:portal|piso|puerta|pta\.?|escalera|bloque|blq\.?|n[uú]mero|n[uú]m\.?|n\.?)[\s:#-]*[\wºª./-]+/gi, ' ')
      .replace(/\b\d+[ºª]\s*[a-z]?\b/gi, ' ')
      .replace(/\s+/g, ' ').replace(/[,;\s]+$/g, '').trim();
    const queries = Array.from(new Set([
      [rawAddress, inferredIsland, 'Canarias, España'].filter(Boolean).join(', '),
      [rawAddress, 'Canarias, España'].filter(Boolean).join(', '),
      [rawAddress, inferredIsland].filter(Boolean).join(', '),
      [cleanAddress, inferredIsland, 'Canarias, España'].filter(Boolean).join(', '),
      rawAddress
    ].filter(Boolean)));
    const candidateLists = await Promise.all(queries.map(async query => {
      const url = CARTOCIUDAD_CANDIDATES_URL + '?' + new URLSearchParams({ q: query, limit: '15' }).toString();
      const results = await fetchGeocoderJson(url);
      return { query, candidates: (Array.isArray(results) ? results : results ? [results] : []).filter(Boolean) };
    }));
    const province = ['Tenerife', 'La Palma', 'La Gomera', 'El Hierro'].includes(inferredIsland) ? 'Santa Cruz de Tenerife' : ['Gran Canaria', 'Lanzarote', 'Fuerteventura', 'La Graciosa'].includes(inferredIsland) ? 'Las Palmas' : '';
    const allCandidates = candidateLists.flatMap(group => group.candidates.map(row => ({ row, query: group.query })));
    const canaryCandidates = allCandidates.filter(({ row, query }) => {
      const region = normalizeSearchText(row.comunidadAutonoma || row.autonomousCommunity || row.ccaa || '');
      const knownCanary = row.comunidadAutonomaCode === '05' || region.includes('canarias');
      if (region && !region.includes('canarias')) return false;
      if (province && row.province && normalizeSearchText(row.province) !== normalizeSearchText(province)) return false;
      const coords = coordinatesFromGeocoder(row);
      if (coords) {
        const inCanaryBounds = coords[0] >= 26.5 && coords[0] <= 30.2 && coords[1] >= -18.7 && coords[1] <= -12.0;
        if (!inCanaryBounds) return false;
        const center = ISLAND_CENTERS[inferredIsland];
        if (center) {
          const maxKm = { 'Gran Canaria': 75, Tenerife: 80, Lanzarote: 45, Fuerteventura: 75, 'La Palma': 45, 'La Gomera': 35, 'El Hierro': 25, 'La Graciosa': 15 }[inferredIsland] || 100;
          if (Math.hypot((coords[0] - center[0]) * 111, (coords[1] - center[1]) * 102) > maxKm) return false;
        }
        return true;
      }
      return knownCanary || (!region && !row.province && /canarias/i.test(query));
    });
    const requestedNumber = rawAddress.split(',')[0].match(/(?:^|\s)(\d+[a-z]?)\s*$/i);
    const exactPortal = requestedNumber && canaryCandidates.find(({ row }) => row.type === 'portal' && String(row.portalNumber || '').toLowerCase() === requestedNumber[1].toLowerCase() && coordinatesFromGeocoder(row));
    const portalCandidate = exactPortal || canaryCandidates.find(({ row }) => row.type === 'portal' && coordinatesFromGeocoder(row));
    if (portalCandidate) return { coords: coordinatesFromGeocoder(portalCandidate.row), label: portalCandidate.row.address || rawAddress, quality: exactPortal ? 'portal exacto' : 'portal cercano', source: 'address' };

    const pointCandidate = canaryCandidates.find(({ row }) => coordinatesFromGeocoder(row) && ['poblacion', 'municipio', 'entidadpoblacion', 'toponimo', 'poi', 'codigopostal'].includes(normalizeSearchText(row.type || '').replace(/\s/g, '')));
    if (pointCandidate) return { coords: coordinatesFromGeocoder(pointCandidate.row), label: pointCandidate.row.address || rawAddress, quality: 'localidad aproximada', source: 'address-approx-locality' };

    const streetCandidate = canaryCandidates.find(({ row }) => row.type === 'callejero' || /calle|avenida|carretera|vial|street|road/i.test(String(row.type || '')));
    const findQueries = Array.from(new Set([streetCandidate && streetCandidate.row.address, streetCandidate && streetCandidate.query, rawAddress].filter(Boolean)));
    const foundRows = await Promise.all(findQueries.slice(0, 3).map(async query => {
      const url = CARTOCIUDAD_FIND_URL + '?' + new URLSearchParams({ q: query }).toString();
      return await fetchGeocoderJson(url);
    }));
    for (const found of foundRows) {
      const rows = (Array.isArray(found) ? found : found ? [found] : []).filter(Boolean);
      const result = rows.find(row => {
        const coords = coordinatesFromGeocoder(row);
        return coords && coords[0] >= 26.5 && coords[0] <= 30.2 && coords[1] >= -18.7 && coords[1] <= -12.0 && (!province || !row.province || normalizeSearchText(row.province) === normalizeSearchText(province));
      });
      if (result) return { coords: coordinatesFromGeocoder(result), label: result.address || (streetCandidate && streetCandidate.row.address) || rawAddress, quality: 'calle localizada', source: 'address-approx-street' };
    }
    if (streetCandidate) {
      const coords = coordinatesFromGeocoder(streetCandidate.row);
      if (coords) return { coords, label: streetCandidate.row.address || rawAddress, quality: 'calle aproximada', source: 'address-approx-street' };
    }

    const canaryStatsResult = await geocodeWithCanaryStats(rawAddress, inferredIsland);
    if (canaryStatsResult) return canaryStatsResult;

    throw new Error('Los geocodificadores no devolvieron un punto para esta dirección. Comprueba calle, número, municipio e isla; el punto no se sustituirá por el centro de la isla.');
  }
  function openSolarConfig(workId) {
    const work = data.works.find(row => row.id === workId);
    if (!work) return toast('No se encontró la obra para preparar el estudio solar.', 'bad');
    const client = data.clients.find(row => row.id === work.clientId);
    const saved = work.solarStudy && work.solarStudy.config || {};
    const site = solarWorkLocation(work, client);
    const savedCoords = siteCoordinates(saved);
    const savedAddressMatches = !!saved.locationAddress && normalizeSearchText(saved.locationAddress) === normalizeSearchText(site.address);
    const keepSaved = savedCoords && ((saved.locationSource === 'manual' && (!saved.locationAddress || savedAddressMatches)) || savedAddressMatches || (!site.address && !site.coords));
    const coords = (keepSaved && savedCoords) || site.coords || (!site.address && savedCoords) || [];
    const manualCoords = savedCoords && ((saved.locationSource === 'manual' && (!saved.locationAddress || savedAddressMatches)) || (!site.coords && !site.address));
    const latitude = manualCoords ? savedCoords[0] : '';
    const longitude = manualCoords ? savedCoords[1] : '';
    const mapRecord = coords.length ? { latitude: coords[0], longitude: coords[1] } : null;
    const mapLink = '<a class="text-link" href="' + esc(grafcanViewerUrl(mapRecord, site.island)) + '" target="_blank" rel="noopener">Abrir GRAFCAN para revisar la ubicación ↗</a>';
    const approximateLocation = savedCoords && (savedAddressMatches || !site.address) && /approx|automatic/.test(saved.locationSource || '');
    const locationMessage = coords.length
      ? '<div class="solar-autolocation"><strong>' + (approximateLocation ? 'Ubicación aproximada detectada' : 'Ubicación tomada de la ficha') + '</strong><span>' + esc(site.address || site.island || saved.locationAddress || 'Coordenadas guardadas') + '</span>' + (approximateLocation ? '<small>' + esc(saved.locationQuality || 'Coincidencia aproximada del callejero') + '. Revisa el punto en GRAFCAN antes de usar la producción en el presupuesto.</small>' : '') + '</div>'
      : '<div class="solar-autolocation"><strong>Buscaré la ubicación desde la dirección guardada</strong><span>' + esc(site.address || site.island || 'Añade una dirección completa a la obra o al cliente') + (site.island ? ' · ' + esc(site.island) : '') + '</span><small>Se consultan CartoCiudad y el geocodificador del Gobierno de Canarias. Si no se localiza, la app te avisará; no asignará coordenadas inventadas. Puedes dejar las coordenadas vacías.</small></div>';
    const modal = '<div class="modal-backdrop" data-action="backdrop"><section class="modal solar-config-modal" role="dialog" aria-modal="true" aria-labelledby="solar-config-title"><div class="modal-head"><h2 id="solar-config-title">Configurar estudio PVGIS</h2><button type="button" class="close-btn" data-action="close-modal" aria-label="Cerrar">×</button></div><form id="solar-config-form" data-work-id="' + esc(workId) + '"><div class="modal-body"><p class="modal-note">' + esc(work.name) + ' · ' + esc(site.address || site.island || 'Ubicación por definir') + '</p>' + locationMessage + mapLink + '<details class="solar-manual-location"><summary>Ajustar el punto del tejado manualmente (opcional)</summary><p class="hint">Normalmente basta con la dirección. Usa estas coordenadas solo si quieres desplazar el punto hasta el tejado.</p><div class="fields solar-config-fields"><div class="field"><label for="solar-latitude">Latitud</label><input id="solar-latitude" name="latitude" type="number" step="0.000001" min="-90" max="90" value="' + esc(latitude) + '"></div><div class="field"><label for="solar-longitude">Longitud</label><input id="solar-longitude" name="longitude" type="number" step="0.000001" min="-180" max="180" value="' + esc(longitude) + '"></div></div></details><div class="fields solar-config-fields"><div class="field"><label for="solar-power">Potencia pico (kWp)</label><input id="solar-power" name="peakPower" type="number" min="0.1" max="1000" step="0.1" value="' + esc(saved.peakPower == null ? '5' : saved.peakPower) + '" required></div><div class="field"><label for="solar-loss">Pérdidas del sistema (%)</label><input id="solar-loss" name="loss" type="number" min="0" max="99" step="0.1" value="' + esc(saved.loss == null ? '14' : saved.loss) + '" required></div><div class="field"><label for="solar-tilt">Inclinación del panel (°)</label><input id="solar-tilt" name="tilt" type="number" min="0" max="90" step="1" value="' + esc(saved.tilt == null ? '15' : saved.tilt) + '" required></div><div class="field"><label for="solar-azimuth">Orientación (°)</label><input id="solar-azimuth" name="azimuth" type="number" min="-180" max="180" step="1" value="' + esc(saved.azimuth == null ? '0' : saved.azimuth) + '" required><span class="hint">0° sur · 90° oeste · −90° este</span></div><div class="field full"><label for="solar-mounting">Montaje</label><select id="solar-mounting" name="mounting"><option value="building"' + (saved.mounting !== 'free' ? ' selected' : '') + '>Sobre tejado / integrado en edificio</option><option value="free"' + (saved.mounting === 'free' ? ' selected' : '') + '>Estructura independiente</option></select></div></div><div class="solar-download-steps"><strong>Cómo guardar el resultado real</strong><ol><li>Guarda la configuración y abre PVGIS.</li><li>PVGIS descargará su resultado como archivo JSON.</li><li>Vuelve a esta obra y pulsa «Importar resultado JSON».</li></ol><p>El archivo queda guardado en la ficha y se sincroniza entre tus dispositivos.</p></div></div><div class="modal-foot"><span></span><div><button type="button" class="btn" data-action="close-modal">Cancelar</button><button type="submit" class="btn btn-primary">Guardar y calcular con PVGIS</button></div></div></form></section></div>';
    $('#modal-root').innerHTML = modal;
  }

  function solarApiUrl(config) {
    const params = new URLSearchParams({ lat: String(config.latitude), lon: String(config.longitude), peakpower: String(config.peakPower), loss: String(config.loss), angle: String(config.tilt), aspect: String(config.azimuth), mountingplace: config.mounting || 'building', pvtechchoice: 'crystSi', raddatabase: 'PVGIS-SARAH3', outputformat: 'json', browser: '1' });
    return PVGIS_CALC_URL + '?' + params.toString();
  }

  function openPVGISDownload(config) {
    const link = document.createElement('a');
    link.href = solarApiUrl(config);
    link.target = '_blank';
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  async function saveSolarConfiguration(form) {
    const workId = form.dataset.workId;
    const work = data.works.find(row => row.id === workId);
    if (!work) return toast('No se encontró la obra donde guardar el estudio.', 'bad');
    const values = Object.fromEntries(new FormData(form).entries());
    const client = data.clients.find(row => row.id === work.clientId);
    const site = solarWorkLocation(work, client);
    const latitudeInput = String(values.latitude || '').trim();
    const longitudeInput = String(values.longitude || '').trim();
    if (!!latitudeInput !== !!longitudeInput) return toast('Para fijar el punto manualmente, introduce latitud y longitud.', 'bad');
    let coords = latitudeInput && longitudeInput ? [num(latitudeInput), num(longitudeInput)] : site.coords;
    let locationSource = latitudeInput && longitudeInput ? 'manual' : 'linked';
    let locationLabel = site.address;
    let locationQuality = site.coords ? 'coordenadas guardadas en la ficha' : '';
    if (!coords) {
      const submit = $('[type="submit"]', form);
      if (submit) { submit.disabled = true; submit.textContent = 'Buscando dirección…'; }
      try {
        const located = await geocodeCanaryAddress(site.address, site.island);
        coords = located.coords;
        locationLabel = located.label || site.address || site.island || '';
        locationSource = located.source || 'address';
        locationQuality = located.quality || '';
      } catch (error) {
        if (submit) { submit.disabled = false; submit.textContent = 'Guardar y calcular con PVGIS'; }
        toast((error && error.message ? error.message + ' ' : '') + 'No se han guardado coordenadas. Puedes corregir la dirección o ajustar el punto manualmente si lo prefieres.', 'bad');
        return;
      }
      if (submit) { submit.disabled = false; submit.textContent = 'Guardar y calcular con PVGIS'; }
    }
    const config = { latitude: num(coords[0]), longitude: num(coords[1]), locationAddress: locationLabel || site.address || site.island || 'Canarias', locationSource, locationQuality, peakPower: num(values.peakPower), loss: num(values.loss), tilt: num(values.tilt), azimuth: num(values.azimuth), mounting: values.mounting === 'free' ? 'free' : 'building', updatedAt: nowIso() };
    if (!Number.isFinite(config.latitude) || Math.abs(config.latitude) > 90 || !Number.isFinite(config.longitude) || Math.abs(config.longitude) > 180 || config.peakPower <= 0 || config.loss < 0 || config.loss >= 100 || config.tilt < 0 || config.tilt > 90 || config.azimuth < -180 || config.azimuth > 180) return toast('Revisa las coordenadas y los parámetros del sistema.', 'bad');
    const study = Object.assign({}, work.solarStudy || {}, { config });
    if (!commitChange(() => {
      work.solarStudy = study;
      if (!/^automatic|approx/.test(locationSource)) {
        if (work.latitude == null || work.latitude === '') work.latitude = config.latitude;
        if (work.longitude == null || work.longitude === '') work.longitude = config.longitude;
      }
      if (!work.address && site.address) work.address = site.address;
      if (!work.island && site.island) work.island = site.island;
      work.updatedAt = nowIso();
    })) return;
    $('#modal-root').innerHTML = '';
    renderDetail('work', workId);
    openPVGISDownload(config);
    toast((/^automatic|approx/.test(locationSource) ? 'Ubicación automática aproximada guardada (' + locationQuality + '). ' : 'Ubicación guardada. ') + 'Se abre PVGIS; después importa el JSON desde esta obra.', 'good');
  }

  function downloadSolarResult(workId) {
    const work = data.works.find(row => row.id === workId);
    const config = work && work.solarStudy && work.solarStudy.config;
    if (!config) return toast('Primero configura el estudio solar de esta obra.', 'bad');
    openPVGISDownload(config);
    toast('Se ha abierto la descarga oficial de PVGIS. Después importa el archivo JSON en esta obra.', 'good');
  }

  function importSolarResult(file, workId) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return toast('El resultado supera el tamaño permitido para un informe PVGIS.', 'bad');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const source = JSON.parse(String(reader.result || '{}'));
        const totals = source.outputs && source.outputs.totals && source.outputs.totals.fixed;
        const rows = source.outputs && source.outputs.monthly && source.outputs.monthly.fixed;
        const location = source.inputs && source.inputs.location;
        const module = source.inputs && source.inputs.pv_module;
        const fixed = source.inputs && source.inputs.mounting_system && source.inputs.mounting_system.fixed;
        const work = data.works.find(row => row.id === workId);
        if (!work || !totals || !Array.isArray(rows) || rows.length !== 12 || !location || !module || !fixed) throw new Error('La estructura del informe no coincide con el resultado de PVGIS 5.3.');
        const latitude = Number(location.latitude);
        const longitude = Number(location.longitude);
        const peakPower = Number(module.peak_power);
        const annualKwh = Number(totals.E_y);
        if (![latitude, longitude, peakPower, annualKwh].every(Number.isFinite) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || peakPower <= 0 || annualKwh <= 0) throw new Error('El informe no contiene valores de ubicación o producción válidos.');
        const current = work.solarStudy && work.solarStudy.config;
        const sourceTilt = Number(fixed.slope && fixed.slope.value) || 0;
        const sourceAzimuth = Number(fixed.azimuth && fixed.azimuth.value) || 0;
        const sourceLoss = Number(module.system_loss) || 0;
        const sourceMounting = String(fixed.type || '').toLowerCase().includes('free') ? 'free' : 'building';
        if (current && (Math.abs(num(current.latitude) - latitude) > 0.001 || Math.abs(num(current.longitude) - longitude) > 0.001 || Math.abs(num(current.peakPower) - peakPower) > 0.05 || Math.abs(num(current.loss) - sourceLoss) > 0.1 || Math.abs(num(current.tilt) - sourceTilt) > 1 || Math.abs(num(current.azimuth) - sourceAzimuth) > 1 || (current.mounting || 'building') !== sourceMounting)) throw new Error('El archivo no coincide con los parámetros guardados en esta obra. Descárgalo de nuevo desde aquí y luego impórtalo.');
        const config = { latitude, longitude, peakPower, loss: sourceLoss, tilt: sourceTilt, azimuth: sourceAzimuth, mounting: sourceMounting, updatedAt: nowIso() };
        const monthly = rows.map(row => ({ month: Number(row.month), energyKwh: Number(row.E_m), irradiationKwhM2: Number(row['H(i)_m']) })).filter(row => Number.isInteger(row.month) && Number.isFinite(row.energyKwh) && Number.isFinite(row.irradiationKwhM2)).sort((a, b) => a.month - b.month);
        if (monthly.length !== 12 || monthly.some((row, index) => row.month !== index + 1)) throw new Error('El informe no incluye los doce valores mensuales de producción.');
        const radiationDatabase = source.inputs.meteo_data && source.inputs.meteo_data.radiation_db || 'PVGIS';
        const result = { latitude, longitude, elevation: Number(location.elevation) || null, annualKwh, specificYield: annualKwh / peakPower, annualIrradiation: Number(totals['H(i)_y']) || 0, annualDeviation: Number(totals.SD_y) || 0, radiationDatabase: String(radiationDatabase), config, monthly, generatedAt: nowIso() };
        if (!commitChange(() => { work.solarStudy = Object.assign({}, work.solarStudy || {}, { config, result }); work.updatedAt = nowIso(); })) return;
        renderDetail('work', workId);
        toast('Estudio PVGIS guardado en la obra con los doce meses de producción.', 'good');
      } catch (error) {
        toast(error && error.message ? error.message : 'No se pudo leer el informe PVGIS. Selecciona el JSON descargado desde esta obra.', 'bad');
      }
    };
    reader.onerror = () => toast('No se pudo leer el archivo seleccionado.', 'bad');
    reader.readAsText(file);
  }

  function workQuickActions(work) {
    const client = data.clients.find(record => record.id === work.clientId);
    const address = siteAddress(work, null, client);
    const island = siteIsland(work, null, client);
    const coords = siteCoordinates(work) || siteCoordinates(client);
    const mapRecord = coords ? { latitude: coords[0], longitude: coords[1] } : null;
    const arrival = whatsappUrl(client && client.phone, clientArrivalMessage(client, work, address));
    return (address || coords ? '<a class="btn btn-sm" href="' + esc(directionsUrl(mapRecord, address, island)) + '" target="_blank" rel="noopener">↗ Ruta</a>' : '') + '<a class="btn btn-sm" href="' + esc(grafcanViewerUrl(mapRecord, island)) + '" target="_blank" rel="noopener">GRAFCAN</a>' + (arrival ? '<a class="btn btn-sm" href="' + esc(arrival) + '" target="_blank" rel="noopener">Avisar</a>' : '');
  }

  function flowSteps(labels, complete, active) {
    return '<div class="flow-steps flow-steps-' + labels.length + '">' + labels.map((label, index) => '<div class="flow-step ' + (complete(index) ? 'is-done' : '') + (active === index ? ' is-active' : '') + '"><span class="flow-step-dot">' + (complete(index) ? '✓' : String(index + 1)) + '</span><span>' + esc(label) + '</span></div>').join('') + '</div>';
  }

  function leadProcessPanel(item) {
    const stages = ['Nuevo', 'Contactado', 'Cualificado', 'Propuesta enviada', 'Ganado'];
    const lost = item.stage === 'Perdido';
    const current = item.clientId ? 4 : Math.max(0, stages.indexOf(item.stage));
    const next = stages[Math.min(current + 1, stages.length - 1)];
    const steps = flowSteps(['Lead nuevo', 'Contactado', 'Cualificado', 'Propuesta', 'Cliente'], index => !lost && index < current, lost ? -1 : current);
    let nextAction = '';
    if (lost) nextAction = '<button type="button" class="btn btn-sm" data-action="reopen-lead" data-id="' + esc(item.id) + '">Reabrir oportunidad</button><span class="workflow-hint">Esta oportunidad está cerrada como perdida.</span>';
    else if (item.clientId) nextAction = '<button type="button" class="btn btn-primary btn-sm" data-action="detail" data-type="client" data-id="' + esc(item.clientId) + '">Abrir cliente →</button>' + (item.workId ? '<button type="button" class="btn btn-sm" data-action="detail" data-type="work" data-id="' + esc(item.workId) + '">Abrir obra →</button>' : '<button type="button" class="btn btn-sm" data-action="quick-new" data-type="work" data-client-id="' + esc(item.clientId) + '">Crear primera obra →</button>');
    else if (item.stage === 'Ganado') nextAction = '<span class="workflow-hint">Oportunidad ganada. Crea la ficha de cliente para continuar.</span><button type="button" class="btn btn-primary btn-sm" data-action="convert-lead" data-id="' + esc(item.id) + '">Crear cliente →</button>';
    else nextAction = '<span class="workflow-hint">Siguiente paso recomendado: ' + esc(item.stage === 'Propuesta enviada' ? 'convertirlo en cliente cuando acepte.' : 'marcar «' + next + '» cuando avances.') + '</span><button type="button" class="btn btn-sm" data-action="quick-new" data-type="event" data-lead-id="' + esc(item.id) + '">Programar seguimiento</button>' + (item.stage === 'Propuesta enviada' ? '<button type="button" class="btn btn-primary btn-sm" data-action="convert-lead" data-id="' + esc(item.id) + '">Pasar a cliente →</button>' : '<button type="button" class="btn btn-primary btn-sm" data-action="advance-lead" data-id="' + esc(item.id) + '">Avanzar a ' + esc(next) + ' →</button>');
    return '<section class="context-panel"><div class="context-panel-head"><div><p class="eyebrow">SIGUIENTE PASO</p><h3>Proceso comercial</h3><p>Avanza la oportunidad desde aquí sin volver a editarla.</p></div>' + badge(lost ? 'Perdido' : item.clientId ? 'Cliente' : item.stage || 'Nuevo') + '</div>' + steps + '<div class="workflow-next">' + nextAction + '</div>' + (item.clientId ? '<div class="quick-actions">' + quickAction('Crear obra', 'work', { type: 'client', item: data.clients.find(x => x.id === item.clientId) || { id: item.clientId } }, 'Empieza el proyecto') + quickAction('Crear presupuesto', 'quote', { type: 'client', item: data.clients.find(x => x.id === item.clientId) || { id: item.clientId } }, 'Prepara la propuesta') + '</div>' : '') + '</section>';
  }

  function clientWorkProcessPanel(type, item, id) {
    const works = type === 'client' ? data.works.filter(x => x.clientId === id) : [item];
    const workIds = new Set(works.map(x => x.id));
    const quotes = data.quotes.filter(x => type === 'client' ? x.clientId === id : x.workId === id);
    const invoices = data.invoices.filter(x => type === 'client' ? x.clientId === id : x.workId === id);
    const hasWork = works.length > 0;
    const hasQuote = quotes.length > 0;
    const hasInvoice = invoices.length > 0;
    const labels = ['Cliente', 'Obra', 'Presupuesto', 'Factura'];
    const done = [true, hasWork, hasQuote, hasInvoice];
    const active = done.findIndex((value, index) => index > 0 && !value);
    const focus = active < 0 ? 3 : active;
    const context = { type, item };
    const actions = type === 'client'
      ? quickAction('Crear obra', 'work', context, 'Organiza un nuevo proyecto') + quickAction('Presupuesto', 'quote', context, 'Detalla y envía una oferta') + quickAction('Nueva tarea', 'task', context, 'Apunta el siguiente trabajo') + quickAction('Programar cita', 'event', context, 'Llamada, visita o reunión')
      : quickAction('Nueva tarea', 'task', context, 'Planifica el trabajo') + quickAction('Presupuesto', 'quote', context, 'Detalla horas y materiales') + quickAction('Registrar gasto', 'expense', context, 'Controla el coste de obra') + quickAction('Añadir documento', 'document', context, 'Guarda planos y archivos');
    const hint = !hasWork && type === 'client' ? 'Empieza creando una obra para tener juntos tareas, presupuestos y documentos.' : !hasQuote ? 'Añade un presupuesto cuando quieras concretar el alcance y el precio.' : !hasInvoice ? 'Al aceptar el presupuesto, conviértelo en factura desde su ficha.' : 'Toda la actividad de este proyecto está reunida aquí.';
    return '<section class="context-panel"><div class="context-panel-head"><div><p class="eyebrow">CLIENTE Y PROYECTOS</p><h3>Flujo de trabajo</h3><p>' + esc(hint) + '</p></div></div>' + flowSteps(labels, index => done[index], focus) + '<div class="quick-actions">' + actions + '</div></section>';
  }

  function relatedRecord(type, item) {
    const title = item.name || item.title || item.number || item.company || 'Registro';
    let subtitle = '';
    let amount = '';
    if (type === 'work') { subtitle = item.address || selected(data.clients, item.clientId); amount = money(item.budget); }
    else if (type === 'quote' || type === 'invoice') { subtitle = dateFmt(item.date); amount = money(total(item)); }
    else if (type === 'task') { subtitle = item.due ? 'Vence ' + dateFmt(item.due) : 'Sin fecha límite'; }
    else if (type === 'payment') { subtitle = 'Cobro · ' + dateFmt(item.date); amount = money(item.amount); }
    else if (type === 'expense') { subtitle = item.vendor || item.category || 'Gasto de obra'; amount = money(item.amount); }
    else if (type === 'document') { subtitle = item.kind || 'Documento'; }
    else if (type === 'event') { subtitle = dateFmt(item.date) + (item.time ? ' · ' + item.time : ''); }
    return '<button type="button" class="related-record" data-action="detail" data-type="' + type + '" data-id="' + esc(item.id) + '"><span class="related-record-main"><strong>' + esc(title) + '</strong><small>' + esc(subtitle) + '</small></span><span class="related-record-end">' + (item.status ? badge(item.status) : '') + (amount ? '<strong>' + esc(amount) + '</strong>' : '') + '</span><span class="related-record-arrow">›</span></button>';
  }

  function relationshipGroup(label, type, items) {
    if (!items.length) return '';
    return '<section class="relationship-group"><div class="relationship-group-title"><h4>' + esc(label) + '</h4><span>' + items.length + '</span></div><div class="relationship-list">' + items.map(item => relatedRecord(type, item)).join('') + '</div></section>';
  }

  function renderRelationships(type, item, id) {
    let groups = '';
    let history = '';
    if (type === 'client') {
      const works = data.works.filter(x => x.clientId === id);
      const workIds = new Set(works.map(x => x.id));
      const related = record => record.clientId === id || workIds.has(record.workId);
      const invoices = data.invoices.filter(related);
      const invoiceIds = new Set(invoices.map(invoice => invoice.id));
      const sections = [
        ['Obras', 'work', works], ['Presupuestos', 'quote', data.quotes.filter(related)],
        ['Facturas', 'invoice', invoices], ['Cobros', 'payment', data.payments.filter(payment => invoiceIds.has(payment.invoiceId))],
        ['Tareas', 'task', data.tasks.filter(related)], ['Documentos', 'document', data.documents.filter(related)],
        ['Citas', 'event', data.events.filter(related)]
      ];
      groups = sections.map(([label, kind, records]) => relationshipGroup(label, kind, records)).join('');
      const recent = sections.flatMap(([, kind, records]) => records.map(record => ({ kind, record, date: record.date || record.createdAt || record.due || '' })))
        .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
      if (recent.length) history = '<section class="relationship-group"><div class="relationship-group-title"><h4>Movimientos recientes</h4></div><div class="relationship-list">' +
        recent.map(({ kind, record }) => relatedRecord(kind, record)).join('') + '</div></section>';
      if (item.sourceLeadId) {
        const source = data.leads.find(x => x.id === item.sourceLeadId);
        if (source) groups = '<div class="source-lead-note">Convertido desde el lead <button type="button" data-action="detail" data-type="lead" data-id="' + esc(source.id) + '">' + esc(source.name || source.company || 'Abrir oportunidad') + ' ↗</button></div>' + groups;
      }
    } else if (type === 'work') {
      groups = relationshipGroup('Tareas', 'task', data.tasks.filter(x => x.workId === id)) + relationshipGroup('Presupuestos', 'quote', data.quotes.filter(x => x.workId === id)) + relationshipGroup('Facturas', 'invoice', data.invoices.filter(x => x.workId === id)) + relationshipGroup('Gastos', 'expense', data.expenses.filter(x => x.workId === id)) + relationshipGroup('Documentos', 'document', data.documents.filter(x => x.workId === id)) + relationshipGroup('Citas', 'event', data.events.filter(x => x.workId === id));
    }
    return groups ? '<div class="relationships"><div class="relationships-heading"><div><p class="eyebrow">HISTORIAL RELACIONADO</p><h3>' + (type === 'client' ? 'Actividad del cliente' : 'Actividad de la obra') + '</h3></div></div>' + history + '<div class="relationship-grid">' + groups + '</div></div>' : '';
  }

  function activityContext(type, item) {
    const client = type === 'client' ? item : type === 'work' ? data.clients.find(row => row.id === item.clientId) : null;
    const lead = type === 'lead' ? item : data.leads.find(row => row.id === (item.sourceLeadId || (client && client.sourceLeadId) || ''));
    return {
      type,
      id: item.id,
      leadId: lead ? lead.id : type === 'lead' ? item.id : '',
      clientId: type === 'client' ? item.id : type === 'work' ? item.clientId || '' : item.clientId || (lead && lead.clientId) || '',
      workId: type === 'work' ? item.id : type === 'lead' ? item.workId || '' : '',
      ownerType: type,
      ownerId: item.id
    };
  }

  function findActivity(id) {
    for (const [type, collection] of [['lead', 'leads'], ['client', 'clients'], ['work', 'works']]) {
      for (const record of data[collection]) {
        const activity = (record.activityLog || []).find(row => row.id === id);
        if (activity) return { activity, record, ownerType: type, ownerId: record.id };
      }
    }
    return null;
  }

  function activitiesFor(type, item) {
    const sources = [{ type, record: item }];
    if (type === 'lead') {
      const client = data.clients.find(row => row.id === item.clientId) || data.clients.find(row => row.sourceLeadId === item.id);
      if (client) sources.push({ type: 'client', record: client });
      data.works.filter(work => work.id === item.workId || work.sourceLeadId === item.id || (client && work.clientId === client.id)).forEach(record => sources.push({ type: 'work', record }));
    }
    if (type === 'client') {
      data.works.filter(work => work.clientId === item.id).forEach(record => sources.push({ type: 'work', record }));
      data.leads.filter(lead => lead.clientId === item.id || (item.sourceLeadId && lead.id === item.sourceLeadId)).forEach(record => sources.push({ type: 'lead', record }));
    }
    if (type === 'work') {
      const client = data.clients.find(row => row.id === item.clientId);
      if (client) sources.push({ type: 'client', record: client });
      data.leads.filter(lead => lead.workId === item.id || (client && lead.clientId === client.id) || (item.sourceLeadId && lead.id === item.sourceLeadId)).forEach(record => sources.push({ type: 'lead', record }));
    }
    const found = new Map();
    sources.forEach(source => (source.record.activityLog || []).forEach(activity => {
      if (!found.has(activity.id)) found.set(activity.id, Object.assign({}, activity, { activityOwnerType: source.type, activityOwnerId: source.record.id }));
    }));
    return Array.from(found.values()).sort((a, b) => String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || '')) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  function activityTimeline(type, item) {
    if (!['lead', 'client', 'work'].includes(type)) return '';
    const context = activityContext(type, item);
    const activities = activitiesFor(type, item);
    const icons = { Llamada: '☎', WhatsApp: '◉', Correo: '✉', Visita: '⌖', Reunión: '◷', Nota: '✎' };
    const rows = activities.length ? activities.map(activity => '<article class="activity-entry"><span class="activity-mark" aria-hidden="true">' + (icons[activity.kind] || '•') + '</span><div class="activity-entry-main"><div class="activity-meta"><strong>' + esc(activity.kind || 'Nota') + '</strong><time datetime="' + esc(activity.date || '') + '">' + esc(dateFmt(activity.date) + (activity.time ? ' · ' + activity.time : '')) + '</time></div><p>' + esc(activity.summary || '') + '</p>' + (activity.nextDate ? '<small class="activity-followup">Próximo seguimiento · ' + esc(dateFmt(activity.nextDate)) + '</small>' : '') + '</div><div class="activity-entry-actions"><button type="button" class="tiny-btn" data-action="edit-activity" data-id="' + esc(activity.id) + '" aria-label="Editar actividad">Editar</button><button type="button" class="tiny-btn danger" data-action="delete-activity" data-id="' + esc(activity.id) + '" aria-label="Eliminar actividad">×</button></div></article>').join('') : '<div class="activity-empty"><strong>Aún no hay contactos registrados</strong><p>Guarda aquí llamadas, WhatsApp, correos, visitas y notas para que el equipo conozca el historial.</p></div>';
    return '<section class="activity-panel"><div class="activity-panel-head"><div><p class="eyebrow">SEGUIMIENTO COMERCIAL</p><h3>Historial de contactos</h3><p>Un registro compartido de lo hablado y el siguiente paso.</p></div><button type="button" class="btn btn-primary btn-sm" data-action="new-activity" data-type="' + esc(context.type) + '" data-id="' + esc(context.id) + '">＋ Registrar contacto</button></div><div class="activity-list">' + rows + '</div></section>';
  }

  function openActivityForm(type, contextId, activityId, whatsappMessage, channel) {
    const found = activityId ? findActivity(activityId) : null;
    const existing = found && found.activity;
    const record = existing ? null : (type === 'lead' ? data.leads.find(row => row.id === contextId) : type === 'client' ? data.clients.find(row => row.id === contextId) : data.works.find(row => row.id === contextId));
    const context = existing ? { type: existing.contextType || type || 'lead', id: existing.contextId || contextId || '', leadId: existing.leadId || '', clientId: existing.clientId || '', workId: existing.workId || '', ownerType: found.ownerType, ownerId: found.ownerId } : record ? activityContext(type, record) : null;
    if (!context) return;
    const item = existing || { kind: channel || (whatsappMessage ? 'WhatsApp' : 'Llamada'), date: today, time: '', summary: (whatsappMessage || '').slice(0, 1200), nextDate: '' };
    const select = ACTIVITY_TYPES.map(kind => '<option value="' + esc(kind) + '"' + (kind === item.kind ? ' selected' : '') + '>' + esc(kind) + '</option>').join('');
    const modal = '<div class="modal-backdrop" data-action="backdrop"><section class="modal activity-modal" role="dialog" aria-modal="true" aria-labelledby="activity-title"><div class="modal-head"><h2 id="activity-title">' + (existing ? 'Editar contacto' : 'Registrar contacto') + '</h2><button type="button" class="close-btn" data-action="close-modal" aria-label="Cerrar">×</button></div><form id="activity-form" data-id="' + esc(existing ? existing.id : '') + '" data-context-type="' + esc(context.type) + '" data-context-id="' + esc(context.id) + '" data-lead-id="' + esc(context.leadId) + '" data-client-id="' + esc(context.clientId) + '" data-work-id="' + esc(context.workId) + '" data-owner-type="' + esc(context.ownerType) + '" data-owner-id="' + esc(context.ownerId) + '"><div class="modal-body"><p class="modal-note">' + (whatsappMessage ? 'Usa este registro después de pulsar Enviar en WhatsApp. Puedes ajustar el texto para que coincida con lo que enviaste.' : 'Este contacto quedará guardado en el historial de la ficha y sincronizado con tus dispositivos.') + '</p><div class="fields"><div class="field"><label for="activity-kind">Tipo de contacto</label><select id="activity-kind" name="kind" required>' + select + '</select></div><div class="field"><label for="activity-date">Fecha</label><input id="activity-date" name="date" type="date" value="' + esc(item.date || today) + '" required></div><div class="field"><label for="activity-time">Hora (opcional)</label><input id="activity-time" name="time" type="time" value="' + esc(item.time || '') + '"></div><div class="field"><label for="activity-next-date">Próximo seguimiento</label><input id="activity-next-date" name="nextDate" type="date" value="' + esc(item.nextDate || '') + '"><span class="hint">La fecha queda visible en el historial y actualiza el seguimiento del lead.</span></div><div class="field full"><label for="activity-summary">Resumen de la conversación</label><textarea id="activity-summary" name="summary" rows="4" maxlength="1200" required placeholder="Qué se habló, qué pidió el cliente y qué acordaron…">' + esc(item.summary || '') + '</textarea></div></div></div><div class="modal-foot"><span></span><div><button type="button" class="btn" data-action="close-modal">Cancelar</button><button type="submit" class="btn btn-primary">Guardar contacto</button></div></div></form></section></div>';
    $('#modal-root').innerHTML = modal;
    const summary = $('#activity-summary');
    if (!existing && summary) setTimeout(() => summary.focus(), 30);
  }

  function saveActivity(form) {
    const id = form.dataset.id;
    const found = id ? findActivity(id) : null;
    const existing = found && found.activity;
    const values = Object.fromEntries(new FormData(form).entries());
    values.kind = ACTIVITY_TYPES.includes(values.kind) ? values.kind : 'Nota';
    values.date = String(values.date || '').trim();
    values.time = String(values.time || '').trim();
    values.summary = String(values.summary || '').trim();
    values.nextDate = String(values.nextDate || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date) || Number.isNaN(new Date(values.date + 'T12:00:00').getTime())) return toast('Indica una fecha válida para el contacto.', 'bad');
    if (values.nextDate && (!/^\d{4}-\d{2}-\d{2}$/.test(values.nextDate) || Number.isNaN(new Date(values.nextDate + 'T12:00:00').getTime()))) return toast('La fecha del próximo seguimiento no es válida.', 'bad');
    if (!values.summary) return toast('Escribe un breve resumen de lo hablado.', 'bad');
    const time = nowIso();
    if (values.nextDate && values.nextDate < values.date) return toast('El próximo seguimiento debe ser el mismo día o posterior al contacto.', 'bad');
    const ownerType = form.dataset.ownerType;
    const ownerCollection = ownerType === 'lead' ? 'leads' : ownerType === 'client' ? 'clients' : ownerType === 'work' ? 'works' : '';
    const ownerId = form.dataset.ownerId;
    const ownerRecord = ownerCollection && data[ownerCollection].find(row => row.id === ownerId);
    if (!ownerRecord) return toast('No se encontró la ficha donde guardar el contacto. Vuelve a abrirla e inténtalo de nuevo.', 'bad');
    const entry = Object.assign({}, existing || {}, values, { id: existing ? existing.id : uid(), leadId: form.dataset.leadId || '', clientId: form.dataset.clientId || '', workId: form.dataset.workId || '', contextType: form.dataset.contextType || '', contextId: form.dataset.contextId || '', activityOwnerType: ownerType, activityOwnerId: ownerId, createdAt: existing ? existing.createdAt : time, updatedAt: time });
    const contextLead = entry.leadId && data.leads.find(row => row.id === entry.leadId);
    const generatedTasks = [];
    let taskUpdated = false;
    let syncedLead = false;
    if (!commitChange(() => {
      ownerRecord.activityLog = Array.isArray(ownerRecord.activityLog) ? ownerRecord.activityLog : [];
      if (existing) {
        const index = ownerRecord.activityLog.findIndex(row => row.id === existing.id);
        if (index < 0) ownerRecord.activityLog.unshift(entry); else ownerRecord.activityLog[index] = entry;
      } else ownerRecord.activityLog.unshift(entry);
      ownerRecord.updatedAt = time;
      if (contextLead) {
        if (entry.nextDate) { contextLead.nextDate = entry.nextDate; contextLead.updatedAt = time; syncedLead = true; }
        else if (existing && existing.nextDate && contextLead.nextDate === existing.nextDate) { contextLead.nextDate = ''; contextLead.updatedAt = time; syncedLead = true; }
      }
      if (entry.nextDate && (entry.contextType !== 'lead' || entry.clientId || entry.workId)) {
        const relatedTask = data.tasks.find(task => task.sourceActivityId === entry.id && isTaskOpen(task));
        const taskValues = { title: 'Seguimiento · ' + (entry.kind || 'Contacto'), clientId: entry.clientId || '', workId: entry.workId || '', due: entry.nextDate, category: 'General', priority: 'Media', status: 'Pendiente', description: 'Seguimiento generado desde el historial: ' + entry.summary, sourceActivityId: entry.id, updatedAt: time };
        if (relatedTask) { Object.assign(relatedTask, taskValues); taskUpdated = true; }
        else { const task = Object.assign({ id: uid(), createdAt: time }, taskValues); data.tasks.unshift(task); generatedTasks.push(task); }
      } else if (!entry.nextDate && existing) {
        const relatedTask = data.tasks.find(task => task.sourceActivityId === entry.id && isTaskOpen(task));
        if (relatedTask) { relatedTask.status = 'Cancelada'; relatedTask.updatedAt = time; }
      }
    })) return;
    $('#modal-root').innerHTML = '';
    renderDetail(entry.contextType, entry.contextId);
    toast((existing ? 'Contacto actualizado' : 'Contacto guardado') + (generatedTasks.length ? ' y tarea de seguimiento creada' : taskUpdated ? ' y tarea de seguimiento actualizada' : '') + (syncedLead ? '; seguimiento del lead actualizado' : '') + '.', 'good');
  }

  function deleteActivity(id) {
    const found = findActivity(id);
    const entry = found && found.activity;
    if (!entry || !confirm('¿Eliminar este contacto del historial?')) return;
    const time = nowIso();
    if (!commitChange(() => {
      found.record.activityLog = (found.record.activityLog || []).filter(row => row.id !== id);
      found.record.updatedAt = time;
      const lead = entry.leadId && data.leads.find(row => row.id === entry.leadId);
      if (lead && entry.nextDate && lead.nextDate === entry.nextDate) { lead.nextDate = ''; lead.updatedAt = time; }
      const task = data.tasks.find(row => row.sourceActivityId === id && isTaskOpen(row));
      if (task) { task.status = 'Cancelada'; task.updatedAt = time; }
    })) return;
    if (entry.contextType && entry.contextId) renderDetail(entry.contextType, entry.contextId); else render();
    toast('Contacto eliminado del historial.', 'good');
  }

  function openConvertLead(id) {
    const lead = data.leads.find(x => x.id === id);
    if (!lead) return;
    const label = lead.company || lead.name || 'este contacto';
    const summary = [lead.name, lead.phone, lead.email, num(lead.value) ? 'Valor estimado: ' + money(lead.value) : ''].filter(Boolean).join(' · ');
    const modal = '<div class="modal-backdrop" data-action="backdrop"><section class="modal conversion-modal" role="dialog" aria-modal="true" aria-labelledby="convert-title"><div class="modal-head"><h2 id="convert-title">Pasar oportunidad a cliente</h2><button type="button" class="close-btn" data-action="close-modal" aria-label="Cerrar">×</button></div><div class="modal-body"><div class="conversion-intro"><span class="quick-action-icon">↗</span><div><strong>' + esc(label) + '</strong><p>' + esc(summary || 'Se conservarán los datos del contacto y el historial del lead.') + '</p></div></div><p class="conversion-question">¿Qué quieres preparar ahora?</p><div class="conversion-choices"><button type="button" class="conversion-choice" data-action="convert-lead-finish" data-create-work="false" data-id="' + esc(id) + '"><span class="choice-mark">1</span><span><strong>Crear solo el cliente</strong><small>Podrás abrir su ficha y crear la obra más tarde.</small></span><span class="choice-arrow">→</span></button><button type="button" class="conversion-choice is-recommended" data-action="convert-lead-finish" data-create-work="true" data-id="' + esc(id) + '"><span class="choice-mark">2</span><span><strong>Crear cliente y primera obra</strong><small>Recomendado si ya está aprobado el trabajo. La obra quedará vinculada al contacto.</small></span><span class="choice-arrow">→</span></button></div><p class="modal-note conversion-footnote">El lead seguirá guardado como historial y quedará enlazado al cliente creado.</p></div></section></div>';
    $('#modal-root').innerHTML = modal;
  }

  function deliveryPanel(type, record) {
    if (type !== 'work' && type !== 'client') return '';
    const works = type === 'work' ? [record] : data.works.filter(work => work.delivery?.act?.client.id === record.id);
    if (!works.length) return '';
    const buttons = works.map(work => {
      const act = work.delivery?.act;
      const label = act ? (type === 'work' ? 'Abrir acta firmada' : work.name + ' · ' + window.GestionDelivery.date(act.signedAt)) : work.delivery ? 'Continuar borrador' : 'Preparar entrega';
      return '<button type="button" class="btn btn-sm" data-action="work-delivery" data-id="' + esc(work.id) + '">' + esc(label) + '</button>';
    }).join('');
    return '<section class="context-panel"><div class="context-panel-head"><div><h3>Entrega y conformidad</h3></div></div><div class="location-actions">' + buttons + '</div></section>';
  }

  function deliveryPreview(draft, signed) {
    const delivery = window.GestionDelivery;
    const details = delivery.details(draft).map(([label, value]) => '<div><dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>').join('');
    const gallery = draft.photos.map(photo => '<figure><img src="' + esc(delivery.imageUrl(photo.image, 'jpeg')) + '" alt="' + esc(delivery.photoLabel(photo.kind)) + '"><figcaption>' + esc(delivery.photoLabel(photo.kind)) + '</figcaption></figure>').join('');
    const signatures = signed ? '<div class="delivery-signatures">' + [draft.customerSignature, draft.technicianSignature].map((signer, index) => '<figure><img src="' + esc(delivery.imageUrl(signer.image, 'png')) + '" alt="Firma de ' + esc(signer.name) + '"><figcaption>' + (index ? 'Técnico' : 'Cliente') + ' · ' + esc(signer.name) + '</figcaption></figure>').join('') + '</div>' : '';
    return '<article class="delivery-act"><dl>' + details + '</dl><h3>Equipos instalados</h3><p>' + esc(draft.equipment) +
      '</p><h3>Comprobaciones</h3><ul>' + delivery.checks.filter(([id]) => draft.checks[id]).map(([, label]) => '<li>' + esc(label) + '</li>').join('') +
      '</ul><h3>Observaciones</h3><p>' + esc(draft.notes || 'Sin observaciones') + '</p><h3>Conformidad</h3><p>' + esc(draft.consent) +
      '</p>' + signatures + '<h3>Fotografías</h3><div class="delivery-gallery">' + gallery + '</div></article>';
  }

  function openWorkDelivery(id) {
    const work = data.works.find(record => record.id === id);
    const client = work && data.clients.find(record => record.id === work.clientId);
    if (!work) return;
    const delivery = window.GestionDelivery;
    const modalRoot = $('#modal-root');
    const button = (action, label, primary = false) => '<button type="button" class="btn' + (primary ? ' btn-primary' : '') + '" data-delivery="' + action + '">' + label + '</button>';
    const frame = (body, footer) => {
      modalRoot.innerHTML = '<div class="modal-backdrop"><section class="modal delivery-modal" role="dialog" aria-modal="true" aria-labelledby="delivery-title"><div class="modal-head"><h2 id="delivery-title">Entrega y conformidad</h2><button type="button" class="close-btn" data-delivery="back" aria-label="Volver a la obra">×</button></div><div class="modal-body">' + body +
        '</div><div class="modal-foot"><div>' + button('back', 'Volver a la obra') + '</div><div>' + footer + '</div></div></section></div>';
      return $('.delivery-modal', modalRoot);
    };
    const savedAct = work.delivery?.act;
    if (savedAct) {
      const modal = frame(deliveryPreview(savedAct, true), button('print', 'Imprimir') + button('share', 'Compartir PDF') + button('pdf', 'Descargar PDF', true));
      modal.onclick = async event => {
        const target = event.target.closest('[data-delivery]');
        if (!target || target.disabled) return;
        const action = target.dataset.delivery;
        if (action === 'back') { renderDetail('work', id); return; }
        if (action === 'print') { printPage(); return; }
        const name = 'acta-entrega-' + String(savedAct.work.name || 'obra').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 70) + '.pdf';
        target.disabled = true;
        try {
          const bytes = await delivery.generatePdf(savedAct);
          if (action === 'share') {
            if (window.AndroidBridge?.sharePdf?.(toBase64Utf8(bytes), name)) return;
            const file = new File([bytes], name, { type: 'application/pdf' });
            if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
          }
          const saved = await download(name, bytes, 'application/pdf');
          if (saved && action === 'share') toast('PDF guardado. Puedes adjuntarlo en WhatsApp o en tu correo.', 'good');
          else if (!saved) toast('El PDF no se guardó.', 'bad');
        } catch (error) {
          if (error.name !== 'AbortError') toast('No se pudo preparar el PDF.', 'bad');
        } finally { target.disabled = false; }
      };
      return;
    }
    if (!client) { toast('Vincula un cliente a la obra antes de preparar la entrega.', 'bad'); return; }
    const previous = work.delivery;
    const draft = clone(previous?.draft || { photos: [], checks: {}, equipment: '', notes: '' });
    function editor() {
      const photoRows = delivery.photos.map(([key, label]) => '<section class="delivery-photo-row"><div><strong>' + esc(label) + '</strong> <small>' + (key === 'extra' ? 'Opcional' : 'Obligatoria') +
        '</small></div><div class="location-actions"><label class="btn btn-sm">Subir fotos<input type="file" accept="image/*" multiple data-photo-kind="' + key +
        '"></label><label class="btn btn-sm">Hacer foto<input type="file" accept="image/*" capture="environment" data-photo-kind="' + key +
        '"></label></div><div class="delivery-thumbnails">' + draft.photos.map((photo, index) => photo.kind === key ? '<figure><img alt="' + esc(label) +
        '" src="' + esc(delivery.imageUrl(photo.image, 'jpeg')) + '"><button type="button" class="tiny-btn" data-delivery="remove" data-index="' + index + '">Quitar</button></figure>' : '').join('') + '</div></section>').join('');
      const checkboxes = delivery.checks.map(([key, label]) => '<label><input type="checkbox" data-check="' + key + '"' + (draft.checks[key] ? ' checked' : '') + '> ' + esc(label) + '</label>').join('');
      const modal = frame('<p>Adjunta fotos nítidas de la instalación y de las etiquetas con números de serie.</p>' + photoRows +
        '<fieldset class="delivery-checks"><legend>Lista de comprobación</legend>' + checkboxes + '</fieldset><div class="fields"><label class="field full">Equipos instalados<textarea data-draft="equipment" rows="3" maxlength="2000" placeholder="Modelo, cantidad y números de serie">' + esc(draft.equipment) +
        '</textarea></label><label class="field full">Observaciones<textarea data-draft="notes" rows="3" maxlength="2000">' + esc(draft.notes) +
        '</textarea></label></div><div role="status" class="delivery-feedback"></div>', button('save', 'Guardar borrador') + button('review', 'Revisar y firmar', true));
      const feedback = $('.delivery-feedback', modal);
      let loading = false;
      function read() {
        draft.equipment = $('[data-draft="equipment"]', modal).value.trim();
        draft.notes = $('[data-draft="notes"]', modal).value.trim();
        $$('[data-check]', modal).forEach(input => { draft.checks[input.dataset.check] = input.checked; });
      }
      modal.onchange = async event => {
        const input = event.target;
        const kind = input.dataset.photoKind;
        if (!kind || !input.files.length || loading) return;
        read();
        const files = [...input.files];
        if (files.length + draft.photos.length > delivery.limit) {
          feedback.textContent = 'Puedes guardar hasta ' + delivery.limit + ' fotos por acta.';
          input.value = '';
          return;
        }
        loading = true;
        modal.setAttribute('aria-busy', 'true');
        feedback.textContent = 'Preparando fotos…';
        try {
          const images = [];
          for (const file of files) images.push({ kind, image: await delivery.compress(file) });
          if (!modal.isConnected) return;
          read();
          draft.photos.push(...images);
          editor();
        } catch (error) {
          feedback.textContent = error.message || 'No se pudo abrir la foto. Prueba con un archivo JPG o PNG.';
          input.value = '';
        } finally {
          loading = false;
          modal.removeAttribute('aria-busy');
        }
      };
      modal.onclick = event => {
        const target = event.target.closest('[data-delivery]');
        if (!target || loading) return;
        read();
        if (target.dataset.delivery === 'back') { renderDetail('work', id); return; }
        if (target.dataset.delivery === 'remove') { draft.photos.splice(Number(target.dataset.index), 1); editor(); return; }
        if (target.dataset.delivery === 'save') {
          if (saveDelivery({ draft: clone(draft) })) { renderDetail('work', id); toast('Borrador de entrega guardado.', 'good'); }
          return;
        }
        const missing = delivery.missing(draft);
        if (missing.length) { feedback.textContent = 'Completa lo que falta: ' + missing.join(' · '); return; }
        review();
      };
    }

    function saveDelivery(value) {
      const current = data.works.find(record => record.id === id);
      if (!current || current.delivery?.act || current.clientId !== client.id || JSON.stringify(current.delivery || null) !== JSON.stringify(previous || null)) {
        toast('La obra o el borrador ha cambiado. Abre de nuevo la ficha antes de continuar.', 'bad');
        return false;
      }
      return commitChange(() => {
        current.delivery = value;
        current.updatedAt = nowIso();
        if (value.act) { current.status = 'Entregada'; current.progress = 100; }
      });
    }

    function review() {
      const act = {
        ...clone(draft),
        company: data.company.name || 'Empresa instaladora',
        client: { id: client.id, name: [client.name, client.company].filter(Boolean).join(' · '), taxId: client.taxId, phone: client.phone, email: client.email, address: client.address },
        work: { id, name: work.name, address: [work.address || client.address, work.island || client.island].filter(Boolean).join(' · ') },
        consent: delivery.consent,
        signedAt: nowIso()
      };
      const signers = [['client', 'Cliente', client.name || client.company], ['tech', 'Técnico', work.owner ? teamName(work.owner) : '']];
      const fields = signers.map(([key, label, name]) => '<fieldset><legend>Firma del ' + label.toLowerCase() + '</legend><label class="field">Nombre<input id="delivery-' + key + '-name" maxlength="140" value="' + esc(name || '') +
        '"></label><canvas width="620" height="210" id="delivery-' + key + '-signature" aria-label="Área de firma: ' + label + '"></canvas>' + button('clear-' + key, 'Limpiar firma') + '</fieldset>').join('');
      const modal = frame(deliveryPreview(act, false) + '<div class="delivery-signatures">' + fields +
        '</div><label class="delivery-consent"><input type="checkbox" id="delivery-consent"> El cliente ha leído y acepta el texto de conformidad.</label><div class="delivery-feedback" role="status"></div>',
        button('edit', 'Editar entrega') + button('finish', 'Firmar y cerrar entrega', true));
      const pads = Object.fromEntries(signers.map(([key]) => [key, delivery.signature($('#delivery-' + key + '-signature', modal))]));
      let finishing = false;
      modal.onclick = async event => {
        const target = event.target.closest('[data-delivery]');
        if (!target || finishing) return;
        const action = target.dataset.delivery;
        if (action === 'back' || action === 'edit') { editor(); return; }
        if (action.startsWith('clear-')) { pads[action.slice(6)].clear(); return; }
        const signatures = signers.map(([key]) => ({ name: $('#delivery-' + key + '-name', modal).value.trim(), image: pads[key].get() }));
        const feedback = $('.delivery-feedback', modal);
        if (!$('#delivery-consent', modal).checked || signatures.some(signature => !signature.name || !signature.image)) {
          feedback.textContent = 'Hace falta la conformidad y el nombre y la firma de las dos personas.';
          return;
        }
        finishing = true;
        target.disabled = true;
        feedback.textContent = 'Generando acta PDF…';
        try {
          const signedAt = nowIso();
          const signed = { ...act, signedAt, customerSignature: { ...signatures[0], signedAt }, technicianSignature: { ...signatures[1], signedAt } };
          await delivery.generatePdf(signed);
          if (!modal.isConnected) return;
          if (saveDelivery({ act: signed })) {
            render();
            openWorkDelivery(id);
            toast('Obra entregada. Acta firmada disponible.', 'good');
          } else feedback.textContent = 'No se cerró la entrega. Revisa el aviso antes de volver a intentarlo.';
        } catch (_) { feedback.textContent = 'No se pudo generar el acta. Las firmas siguen en pantalla para volver a intentarlo.'; }
        finally { finishing = false; target.disabled = false; }
      };
    }
    editor();
  }


  const ASSISTANT_TASKS = {
    quote: 'Revisa las partidas y el margen proporcionado. Señala costes pendientes y posibles duplicados. Sugiere mejoras sin inventar precios.',
    document: 'Resume el archivo. Si adjunto una imagen de factura, extrae proveedor, fecha, número, base, IGIC y total. Marca lo que no se lea con claridad.',
    invoice: 'Revisa la factura, importes e IGIC registrados. Propón un aviso de cobro si corresponde.',
    work: 'Prepara una lista de materiales por revisar, próximos pasos y un borrador breve de entrega según los datos disponibles.',
    inbox: 'Redacta un borrador profesional de WhatsApp. Entrega el borrador ahora usando los datos proporcionados y marcadores como [nombre] para lo que falte.',
    lead: 'Resume la oportunidad y propone siguientes pasos y un borrador para pedir los datos que falten.',
    client: 'Resume la ficha y propone los siguientes pasos.',
    task: 'Ordena esta tarea en pasos prácticos e identifica lo que falta por confirmar.'
  };

  const assistantPending = new Map();
  let assistantRequestId = 0;
  window.__gcAssistantResult = (id, raw) => {
    const complete = assistantPending.get(id);
    if (!complete) return;
    try { complete(JSON.parse(raw)); } catch (_) { complete({ error: 'Respuesta del PC no válida.' }); }
  };

  function askAssistantPc(body) {
    return new Promise(resolve => {
      const id = String(++assistantRequestId);
      const done = value => { clearTimeout(timer); assistantPending.delete(id); resolve(value); };
      const timer = setTimeout(() => done({ error: 'El PC tardó demasiado en responder.' }), body ? 190000 : 14000);
      assistantPending.set(id, done);
      try { window.AndroidBridge.assistantRequest(id, body ? JSON.stringify(body) : null); }
      catch (_) { done({ error: 'No se pudo conectar con el PC.' }); }
    });
  }

  function assistantButton(type, id, label = 'Ayuda con esta ficha') {
    if ((!window.GestionClientesDesktopBridge?.assistantAsk && !window.AndroidBridge?.assistantRequest) || !ASSISTANT_TASKS[type]) return '';
    return '<button type="button" class="btn btn-sm" data-action="local-assistant" data-type="' + esc(type) + '" data-id="' + esc(id || '') + '">' + label + '</button>';
  }

  function assistantContext(type, item) {
    if (!item) return {};
    if (type === 'quote' || type === 'invoice') {
      const items = Array.isArray(item.items) ? item.items : [];
      const base = items.length ? quoteBase(items) : num(item.amount);
      return { numero: item.number, estado: item.status, base, igicPorcentaje: item.taxRate, total: total(item),
        margenCalculado: type === 'quote' ? quoteProfitStats(items, base) : undefined,
        partidas: items.map(({ description, quantity, unit, unitPrice, unitCost }) => ({ description, quantity, unit, unitPrice, unitCost })) };
    }
    if (type === 'work') return {
      obra: item.name, isla: item.island, estado: item.status, avance: item.progress, notas: item.notes,
      tareas: data.tasks.filter(task => task.workId === item.id).map(({ title, status, due }) => ({ title, status, due })),
      entregada: Boolean(item.delivery?.act),
      equiposEntrega: item.delivery?.act?.equipment || item.delivery?.draft?.equipment
    };
    if (type === 'document') return { titulo: item.title, tipo: item.kind, notas: item.notes, archivo: item.attachment?.name };
    return { asunto: item.title || item.name, estado: item.stage || item.status, notas: item.notes, descripcion: item.description };
  }

  async function openAssistant(type, id) {
    const mobile = window.AndroidBridge?.assistantRequest ? window.AndroidBridge : null;
    const bridge = mobile ? { assistantStatus: () => askAssistantPc(null), assistantAsk: askAssistantPc } : window.GestionClientesDesktopBridge;
    const task = ASSISTANT_TASKS[type];
    if (!bridge?.assistantAsk || !task) return;
    const item = data[TYPE_COLLECTION[type]]?.find(record => record.id === id);
    const attachment = type === 'document' && item?.attachment;
    const image = /^image\/(jpeg|png|webp)$/.test(attachment?.type) ? await attachmentContent(attachment).catch(() => '') : '';
    const context = JSON.stringify(assistantContext(type, item));
    const mount = $('#modal-root');
    mount.innerHTML = '<div class="modal-backdrop"><section class="modal assistant-modal" role="dialog" aria-modal="true" aria-labelledby="assistant-title">' +
      '<div class="modal-head"><h2 id="assistant-title">Asistente local</h2><button type="button" class="close-btn" data-assistant="back" aria-label="Cerrar">×</button></div>' +
      '<div class="modal-body"><p class="modal-note" role="status" data-assistant-status>Comprobando Ollama…</p>' +
      (mobile ? '<details data-assistant-pair><summary>Emparejar con el PC</summary><label class="field">Código del PC<input type="password" autocomplete="off" maxlength="160" data-assistant-code></label><button type="button" class="btn btn-sm" data-assistant="pair">Conectar</button> <button type="button" class="btn btn-sm" data-assistant="unpair">Desvincular</button></details>' : '<details><summary>Usar desde Android</summary><div data-assistant-lan></div></details>') +
      '<label class="field">¿Qué quieres revisar?<textarea maxlength="4000" rows="4" data-assistant-prompt>' + esc(task) + '</textarea></label>' +
      (item ? '<label class="assistant-check"><input type="checkbox" data-assistant-context checked> Usar datos de esta ficha</label>' : '') +
      (image ? '<label class="assistant-check"><input type="checkbox" data-assistant-image checked> Leer la foto adjunta</label>' : '') +
      (attachment?.type === 'application/pdf' ? '<p class="hint">Para leer el contenido, adjunta una foto de la factura. Este asistente no interpreta el PDF directamente.</p>' : '') +
      '<label class="field" hidden data-assistant-result>Respuesta para revisar<textarea readonly rows="10" data-assistant-answer></textarea></label></div>' +
      '<div class="modal-foot"><button type="button" class="btn" data-assistant="back">Volver</button><div>' +
      '<button type="button" class="btn" data-assistant="copy" hidden>Copiar respuesta</button><button type="button" class="btn btn-primary" data-assistant="ask" disabled>Consultar</button></div></div></section></div>';
    const modal = $('.assistant-modal', mount);
    const status = $('[data-assistant-status]', modal);
    const ask = $('[data-assistant="ask"]', modal);
    const answer = $('[data-assistant-answer]', modal);
    const copy = $('[data-assistant="copy"]', modal);
    modal.onclick = async event => {
      const button = event.target.closest('[data-assistant]');
      if (!button || button.disabled) return;
      if (button.dataset.assistant === 'back') {
        if (item) renderDetail(type, id);
        else { mount.innerHTML = ''; render(); }
        return;
      }
      const action = button.dataset.assistant;
      if (mobile && (action === 'pair' || action === 'unpair')) {
        const input = $('[data-assistant-code]', modal);
        if (action === 'pair' && !input.value.trim()) { status.textContent = 'Pega el código que muestra el PC.'; return; }
        if (!mobile.assistantPair(action === 'unpair' ? '' : input.value)) { status.textContent = 'Ese código no es válido.'; return; }
        input.value = '';
        await checkAssistant();
        return;
      }
      if (!mobile && action === 'lan-start') {
        button.disabled = true;
        const result = await bridge.assistantLanStart($('[data-assistant-address]', modal).value);
        await renderAssistantLan(result.error);
        return;
      }
      if (!mobile && action === 'lan-stop') { await bridge.assistantLanStop(); await renderAssistantLan(); return; }
      if (!mobile && action === 'lan-copy') {
        const field = $('[data-assistant-lan-code]', modal);
        try { await navigator.clipboard.writeText(field.value); }
        catch (_) { field.focus(); field.select(); }
        return;
      }
      if (button === copy) {
        try { await navigator.clipboard.writeText(answer.value); status.textContent = 'Respuesta copiada.'; }
        catch (_) { answer.focus(); answer.select(); status.textContent = 'Respuesta seleccionada. Pulsa Ctrl+C para copiarla.'; }
        return;
      }
      const prompt = $('[data-assistant-prompt]', modal).value.trim();
      if (!prompt) { status.textContent = 'Escribe la consulta primero.'; return; }
      const includeContext = $('[data-assistant-context]', modal)?.checked;
      const includeImage = $('[data-assistant-image]', modal)?.checked;
      ask.disabled = true;
      copy.hidden = true;
      $('[data-assistant-result]', modal).hidden = true;
      status.textContent = mobile ? 'El PC está generando la respuesta…' : 'Generando respuesta en este ordenador…';
      try {
        const request = { prompt: prompt + (includeContext ? '\n\nDatos de la ficha (JSON):\n' + context.slice(0, 13000) : ''), image: includeImage ? image : '' };
        const result = await bridge.assistantAsk(request);
        if (!modal.isConnected) return;
        if (!result.answer) throw new Error(result.error);
        answer.value = result.answer;
        $('[data-assistant-result]', modal).hidden = false;
        copy.hidden = false;
        status.textContent = 'Respuesta generada. Revísala antes de usarla.';
      } catch (error) { status.textContent = error.message || 'No se pudo completar la consulta.'; }
      finally { ask.disabled = false; }
    };
    async function renderAssistantLan(error) {
      const container = $('[data-assistant-lan]', modal);
      if (!container || !bridge.assistantLanStatus) return;
      const config = await bridge.assistantLanStatus();
      if (!modal.isConnected) return;
      if (config.code) {
        container.innerHTML = '<p class="hint">Copia este código y pégalo en el asistente de Android. Cambia al cerrar la app o detener el acceso.</p><label class="field">Código privado<input type="password" readonly data-assistant-lan-code value="' + esc(config.code) + '"></label><button type="button" class="btn btn-sm" data-assistant="lan-copy">Copiar código</button> <button type="button" class="btn btn-sm" data-assistant="lan-stop">Detener acceso</button>';
      } else {
        const options = (config.addresses || []).map(ip => '<option>' + esc(ip) + '</option>').join('');
        container.innerHTML = (error ? '<p role="status">' + esc(error) + '</p>' : '') + (options
          ? '<label class="field">Dirección del PC en tu Wi-Fi<select data-assistant-address>' + options + '</select></label><button type="button" class="btn btn-sm" data-assistant="lan-start">Activar emparejamiento</button>'
          : '<p class="hint">Conecta el PC a una red local para emparejar un móvil.</p>');
      }
    }
    async function checkAssistant() {
      ask.disabled = true;
      try {
        const state = await bridge.assistantStatus();
        if (!modal.isConnected) return;
        if (state.ready) {
          status.textContent = mobile ? 'Conectado a la IA de tu PC.' : 'Qwen3.5 4B disponible en este ordenador.';
          ask.disabled = false;
        } else if (mobile) {
          status.textContent = state.error || (state.paired ? 'Abre Ollama en el PC y comprueba que el modelo está descargado.' : 'Empareja este móvil con Gestión Clientes en el PC.');
          $('[data-assistant-pair]', modal).open = true;
        } else status.textContent = state.running ? 'Falta descargar el modelo local Qwen3.5 4B en Ollama.' : 'Abre Ollama en este ordenador y vuelve a abrir el asistente.';
      } catch (_) { status.textContent = 'No se pudo comprobar el motor local.'; }
    }
    void checkAssistant();
    if (!mobile) void renderAssistantLan();
  }

  function renderDetail(type, id) {
    const map = { lead: 'leads', client: 'clients', work: 'works', task: 'tasks', quote: 'quotes', invoice: 'invoices', expense: 'expenses', event: 'events', document: 'documents', team: 'team', payment: 'payments' };
    const collection = map[type];
    const item = collection && data[collection].find(x => x.id === id);
    if (!item) return;
    const title = item.name || item.company || item.title || item.number || item.kind || 'Detalle';
    const facts = [];
    const add = (label, value, internal) => { if (value !== '' && value != null) facts.push('<div class="row-item' + (internal ? ' internal-only' : '') + '"><div class="row-main"><div class="row-sub">' + esc(label) + '</div><div class="row-title">' + esc(value) + '</div></div></div>'); };
    if (['lead', 'client'].includes(type)) {
      add('Idioma', CONTACT_LANGUAGES[item.contactLanguage] || '');
      add('Canal preferido', item.contactChannel);
      add('Horario preferido', [item.contactHours, item.contactFrom && item.contactUntil ? item.contactFrom + '–' + item.contactUntil : ''].filter(Boolean).join(' · '));
      add('Consentimiento registrado', item.contactConsent);
      add('Qué le preocupa', item.concern);
    }
    if (type === 'lead') { add('Temperatura', item.temperature); add('Empresa', item.company); add('Estado', item.stage); add('Teléfono', item.phone); add('Correo', item.email); add('Isla', item.island); add('Dirección de visita', item.address); add('Coordenadas', siteCoordinates(item) ? siteCoordinates(item).join(', ') : ''); add('Origen', item.source); add('Valor estimado', money(item.value)); add('Próximo seguimiento', dateFmt(item.nextDate)); add('Notas', item.notes); }
    if (type === 'client') { add('Contacto', item.name); add('CIF / NIF', item.taxId); add('Teléfono', item.phone); add('Correo', item.email); add('Isla', item.island); add('Dirección', item.address); add('Notas', item.notes); }
    if (type === 'work') { add('Cliente', selected(data.clients, item.clientId)); add('Estado', item.status); add('Isla', item.island); add('Dirección', item.address); add('Coordenadas', siteCoordinates(item) ? siteCoordinates(item).join(', ') : ''); add('Inicio', dateFmt(item.start)); add('Entrega prevista', dateFmt(item.end)); add('Presupuesto', money(item.budget)); add('Avance', num(item.progress) + '%'); add('Responsable', teamName(item.owner)); add('Notas', item.notes); }
    if (type === 'task') { add('Tipo de seguimiento', item.category || 'General'); add('Estado', item.status); add('Prioridad', item.priority); add('Obra', workName(item.workId)); add('Cliente', selected(data.clients, item.clientId)); add('Fecha límite', dateFmt(item.due)); add('Responsable', teamName(item.owner)); add('Descripción', item.description); }
    if (type === 'quote') { add('Cliente', selected(data.clients, item.clientId)); add('Obra', workName(item.workId)); add('Estado', item.status); add('Fecha', dateFmt(item.date)); add('Válido hasta', dateFmt(item.validUntil)); if (!Array.isArray(item.items) || !item.items.length) { add('Base imponible', money(item.amount)); add(item.taxName || (num(item.taxRate) === 21 ? 'Impuesto anterior' : 'IGIC'), num(item.taxRate) + '%'); add('Total', money(total(item))); } add('Condiciones para el cliente', item.clientTerms); add('Notas internas', item.notes, true); }
    if (type === 'invoice') { add('Cliente', selected(data.clients, item.clientId)); add('Obra', workName(item.workId)); add('Estado', item.status); add('Emisión', dateFmt(item.date)); add('Vencimiento', dateFmt(item.due)); if (!Array.isArray(item.items) || !item.items.length) { add('Base imponible', money(item.amount)); add(item.taxName || (num(item.taxRate) === 21 ? 'Impuesto anterior' : 'IGIC'), num(item.taxRate) + '%'); add('Total', money(total(item))); } add('Cobrado', money(paidFor(item))); add('Pendiente', money(outstanding(item))); add('Descripción', item.notes); }
    if (type === 'expense') { add('Categoría', item.category); add('Proveedor', item.vendor); add('Fecha', dateFmt(item.date)); add('Importe', money(item.amount)); add('Obra', workName(item.workId)); add('Notas', item.notes); }
    if (type === 'event') { add('Fecha', dateFmt(item.date)); add('Hora', item.time); add('Tipo', item.kind); add('Isla', item.island); add('Dirección', item.address); add('Coordenadas', siteCoordinates(item) ? siteCoordinates(item).join(', ') : ''); add('Responsable', teamName(item.owner)); add('Notas', item.notes); }
    if (type === 'document') {
      add('Tipo', item.kind);
      add('Relacionado con', workName(item.workId) || selected(data.clients, item.clientId));
      add('Factura', selected(data.invoices, item.invoiceId));
      add('Archivo', item.attachment?.name);
      add('Notas', item.notes);
    }
    if (type === 'team') { add('Puesto', item.role); add('Correo', item.email); add('Teléfono', item.phone); add('Estado', item.active === false ? 'Inactivo' : 'Activo'); }
    if (type === 'payment') { add('Factura', selected(data.invoices, item.invoiceId)); add('Fecha', dateFmt(item.date)); add('Método', item.method); add('Importe', money(item.amount)); add('Notas', item.notes); }
    const linkedInvoice = type === 'quote' ? data.invoices.find(invoice => invoice.sourceQuoteId === item.id) : null;
    const quoteInvoiceAction = type !== 'quote' ? '' : linkedInvoice
      ? '<button type="button" class="btn btn-primary btn-sm" data-action="detail" data-type="invoice" data-id="' + esc(linkedInvoice.id) + '">Abrir factura</button>'
      : item.status !== 'Rechazada' ? '<button type="button" class="btn btn-primary btn-sm" data-action="quote-to-invoice" data-id="' + esc(id) + '">Crear factura</button>' : '';
    const documentActionButton = '<button type="button" class="btn btn-sm" data-action="preview-customer-document" data-type="' + esc(type) + '" data-id="' + esc(id) + '">Vista de cliente / compartir PDF</button>';
    const extraActions = type === 'task' ? taskStatusButton(id, item.status) : type === 'lead' && !item.clientId && item.stage !== 'Perdido' ? '<button type="button" class="btn btn-primary btn-sm" data-action="convert-lead" data-id="' + esc(id) + '">Pasar a cliente</button>' : type === 'quote' ? documentActionButton + quoteInvoiceAction : type === 'document' ? documentAction(item) : type === 'invoice' ? '<button type="button" class="btn btn-sm" data-action="invoice-attachment" data-id="' + esc(id) + '">Adjuntar justificante</button>' + documentActionButton + (outstanding(item) > 0 ? '<button class="btn btn-primary btn-sm" data-action="payment" data-id="' + esc(id) + '">Registrar cobro</button>' : '') : '';
    const breakdown = type === 'quote' ? quoteBreakdown(item) : type === 'invoice' && Array.isArray(item.items) && item.items.length ? quoteBreakdown(item) : '';
    const materialsMarkup = type === 'quote' ? quoteMaterialsMarkup(item) : '';
    const quoteInternal = type === 'quote' ? quoteRevisionMarkup(item) + quoteActualCostMarkup(item) : '';
    const internalProfit = ['quote', 'invoice'].includes(type) ? quoteProfitSummaryMarkup() : '';
    const processPanel = type === 'lead' ? leadProcessPanel(item) : ['client', 'work'].includes(type) ? clientWorkProcessPanel(type, item, id) : '';
    const solarPanel = type === 'work' ? renderSolarStudyPanel(item, id) : '';
    const locationPanel = renderLocationPanel(type, item);
    const activityPanel = activityTimeline(type, item);
    const lastContact = ['lead', 'client'].includes(type) && item.phone ? cqLastContact(type, item) : null;
    const idle = cqDays(lastContact?.date);
    const contactBar = ['lead', 'client'].includes(type) && item.phone
      ? '<div class="ctc-bar ' + (idle > 14 ? 'hot' : idle === null || idle > 9 ? 'warm' : 'cool') +
        '" data-contact-group><div class="ctc-info"><strong>' +
        (idle === null ? 'Sin contactos registrados' : idle === 0 ? 'Contactado hoy' : 'Último contacto hace ' + idle + ' d') +
        '</strong><small>' + esc(item.phone) + '</small></div>' + contactActions(type, item, idle, false) + '</div>' : '';
    const pinnedNote = ['lead', 'client'].includes(type) && item.pinnedNote
      ? '<section class="context-panel"><h3>Nota fijada</h3><p>' + esc(item.pinnedNote) + '</p></section>' : '';
    const temperatures = type === 'lead' ? '<section class="context-panel"><h3>Temperatura del lead</h3><div class="view-switch">' + LEAD_TEMPERATURES.map(temperature =>
      '<button type="button" data-action="lead-temperature" data-id="' + esc(id) + '" data-temperature="' + esc(temperature) +
      '" aria-pressed="' + (item.temperature === temperature) + '"' + (item.temperature === temperature ? ' class="active"' : '') + '>' + temperature + '</button>').join('') + '</div></section>' : '';
    const relationships = type === 'invoice'
      ? relationshipGroup('Documentos adjuntos', 'document', data.documents.filter(document => document.invoiceId === id))
      : renderRelationships(type, item, id);
    const imagePreview = type === 'document' && /^image\/(jpeg|png|webp)$/.test(item.attachment?.type)
      ? '<img class="document-preview" alt="' + esc(item.attachment.name) + '" src="' + esc(attachmentImageUrl(item.attachment)) + '">' : '';
    const undoButton = undoSharedEdit.some(({ key, before }) => key === TYPE_COLLECTION[type] && before.id === id)
      ? '<button type="button" class="btn btn-sm" data-action="undo-shared-edit">Deshacer cambio compartido</button>' : '';
    const documentHeader = ['quote', 'invoice'].includes(type) ? documentBrandMarkup(type, item) : '';
    const modal = '<div class="modal-backdrop" data-action="backdrop"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="detail-title"><div class="modal-head"><h2 id="detail-title">' + esc(title) + '</h2><button type="button" class="close-btn" data-action="close-modal" aria-label="Cerrar">×</button></div><div class="modal-body">' + documentHeader + contactBar + pinnedNote + temperatures + processPanel + deliveryPanel(type, item) + solarPanel + activityPanel + locationPanel + '<div class="list">' + facts.join('') + '</div>' + breakdown + materialsMarkup + internalProfit + quoteInternal + imagePreview + relationships + '</div><div class="modal-foot"><div>' + workflowButton(type, item) + extraActions + undoButton + assistantButton(type, id) + '</div><div><button type="button" class="btn btn-danger btn-sm" data-action="delete" data-type="' + type + '" data-id="' + esc(id) + '">Eliminar</button><button type="button" class="btn btn-primary btn-sm" data-action="edit" data-type="' + type + '" data-id="' + esc(id) + '">Editar</button></div></div></section></div>';
    $('#modal-root').innerHTML = modal;
    if (imagePreview && !item.attachment.content) {
      const preview = $('.document-preview', $('#modal-root'));
      attachmentContent(item.attachment).then(content => {
        if (preview.isConnected) preview.src = attachmentImageUrl({ ...item.attachment, content });
      }).catch(() => {});
    }
    if (internalProfit) updateQuoteProfitSummary($('.quote-profit-summary', $('#modal-root')), quoteProfitStats(item.items, item.amount));
  }

  const CONTACT_LANGUAGES = { es: 'Español', en: 'English', de: 'Deutsch' };
  const LEAD_TEMPERATURES = ['Frío', 'Tibio', 'Caliente'];
  const CONTACT_FIELDS = [
    ['contactLanguage', 'Idioma de contacto', 'language'],
    ['contactChannel', 'Canal preferido', 'select', false, ['', 'Llamada', 'WhatsApp', 'Correo']],
    ['contactHours', 'Horario preferido', 'text'],
    ['contactFrom', 'Hora de contacto desde', 'time'],
    ['contactUntil', 'Hora de contacto hasta', 'time'],
    ['contactConsent', 'Consentimiento registrado', 'select', false, ['', 'WhatsApp', 'Correo', 'WhatsApp y correo', 'Denegado']],
    ['pinnedNote', 'Nota fijada', 'textarea', false, null, 'full'],
    ['concern', 'Qué le preocupa', 'text']
  ];

  const FIELDS = {
    lead: [
      ['name', 'Nombre de contacto', 'text', true], ['company', 'Empresa', 'text'], ['taxId', 'CIF / NIF', 'text'], ['phone', 'Teléfono', 'tel'], ['email', 'Correo', 'email'], ['island', 'Isla', 'select', false, CANARY_ISLANDS], ['address', 'Dirección de visita', 'text', false, null, 'full'], ['latitude', 'Latitud (opcional)', 'number'], ['longitude', 'Longitud (opcional)', 'number'], ['source', 'Origen', 'select', false, ['Recomendación', 'Web', 'Llamada', 'Redes sociales', 'Visita', 'Otro']], ['stage', 'Estado del lead', 'select', false, STATUS.lead], ['value', 'Valor estimado (€)', 'number'], ['probability', 'Probabilidad (%)', 'number'], ['nextDate', 'Próximo seguimiento', 'date'], ['owner', 'Responsable', 'team'], ['notes', 'Notas', 'textarea', false, null, 'full'],
      ...CONTACT_FIELDS, ['temperature', 'Temperatura', 'select', false, ['', ...LEAD_TEMPERATURES]]
    ],
    client: [
      ['company', 'Empresa / nombre comercial', 'text', true], ['name', 'Persona de contacto', 'text'], ['taxId', 'CIF / NIF', 'text'], ['phone', 'Teléfono', 'tel'], ['email', 'Correo', 'email'], ['island', 'Isla', 'select', false, CANARY_ISLANDS], ['address', 'Dirección', 'text', false, null, 'full'], ['latitude', 'Latitud (opcional)', 'number'], ['longitude', 'Longitud (opcional)', 'number'], ['notes', 'Notas', 'textarea', false, null, 'full'],
      ...CONTACT_FIELDS, ['pinned', 'Prioridad del cliente', 'select', false, ['', 'Importante']]
    ],
    work: [
      ['name', 'Nombre de la obra', 'text', true], ['clientId', 'Cliente', 'client', true], ['status', 'Estado', 'select', false, STATUS.work], ['island', 'Isla', 'select', false, CANARY_ISLANDS], ['address', 'Dirección de la obra', 'text', false, null, 'full'], ['latitude', 'Latitud (opcional)', 'number'], ['longitude', 'Longitud (opcional)', 'number'], ['start', 'Fecha de inicio', 'date'], ['end', 'Fecha prevista de entrega', 'date'], ['budget', 'Presupuesto (€)', 'number'], ['progress', 'Avance (%)', 'number'], ['owner', 'Responsable', 'team'], ['notes', 'Descripción / notas', 'textarea', false, null, 'full']
    ],
    task: [
      ['title', 'Tarea', 'text', true], ['category', 'Tipo de seguimiento', 'select', false, TASK_CATEGORIES], ['workId', 'Obra relacionada', 'work'], ['clientId', 'Cliente', 'client'], ['due', 'Fecha límite', 'date'], ['priority', 'Prioridad', 'select', false, ['Alta', 'Media', 'Baja']], ['status', 'Estado', 'select', false, STATUS.task], ['owner', 'Responsable', 'team'], ['description', 'Descripción', 'textarea', false, null, 'full']
    ],
    quote: [
      ['title', 'Concepto / asunto', 'text', true], ['number', 'Número de presupuesto', 'text'], ['clientId', 'Cliente', 'client', true], ['workId', 'Obra relacionada', 'work'], ['date', 'Fecha', 'date'], ['validUntil', 'Válido hasta', 'date'], ['sendBy', 'Recordarme enviar el presupuesto el', 'date'], ['taxRate', 'IGIC (%)', 'number'], ['status', 'Estado', 'select', false, STATUS.quote], ['clientTerms', 'Condiciones visibles para el cliente', 'textarea', false, null, 'full'], ['notes', 'Notas internas (no visibles al cliente)', 'textarea', false, null, 'full']
    ],
    invoice: [
      ['title', 'Concepto / asunto', 'text', true], ['number', 'Número de factura', 'text'], ['clientId', 'Cliente', 'client', true], ['workId', 'Obra relacionada', 'work'], ['date', 'Fecha de emisión', 'date'], ['due', 'Fecha de vencimiento', 'date'], ['amount', 'Base imponible (€)', 'number', true], ['taxRate', 'IGIC (%)', 'number'], ['status', 'Estado', 'select', false, STATUS.invoice], ['notes', 'Detalle', 'textarea', false, null, 'full']
    ],
    expense: [
      ['title', 'Concepto del gasto', 'text', true], ['category', 'Categoría', 'select', false, ['Materiales', 'Personal', 'Transporte', 'Herramientas', 'Subcontrata', 'Suministros', 'Otros']], ['vendor', 'Proveedor', 'text'], ['date', 'Fecha', 'date'], ['amount', 'Importe (€)', 'number', true], ['workId', 'Obra relacionada', 'work'], ['paid', 'Estado de pago', 'select', false, ['Pendiente', 'Pagado']], ['notes', 'Notas', 'textarea', false, null, 'full']
    ],
    event: [
      ['title', 'Título', 'text', true], ['date', 'Fecha', 'date', true], ['time', 'Hora', 'time'], ['status', 'Estado de la cita', 'select', false, ['Pendiente', 'Realizada', 'Cancelada']], ['kind', 'Tipo', 'select', false, ['Reunión', 'Llamada', 'Visita de obra', 'Instalación', 'Entrega', 'Otro']], ['owner', 'Responsable', 'team'], ['clientId', 'Cliente', 'client'], ['workId', 'Obra', 'work'], ['island', 'Isla', 'select', false, CANARY_ISLANDS], ['address', 'Dirección de visita', 'text', false, null, 'full'], ['latitude', 'Latitud (opcional)', 'number'], ['longitude', 'Longitud (opcional)', 'number'], ['notes', 'Notas', 'textarea', false, null, 'full']
    ],
    document: [
      ['title', 'Nombre del documento', 'text', true], ['kind', 'Tipo', 'select', false, ['Contrato', 'Plano', 'Foto', 'Permiso', 'Acta', 'Factura', 'Otro']], ['clientId', 'Cliente', 'client'], ['workId', 'Obra relacionada', 'work'], ['notes', 'Notas', 'textarea', false, null, 'full']
    ],
    team: [
      ['name', 'Nombre', 'text', true], ['role', 'Puesto / función', 'text'], ['phone', 'Teléfono', 'tel'], ['email', 'Correo', 'email'], ['active', 'Estado', 'select', false, ['Activo', 'Inactivo']]
    ],
    payment: [
      ['invoiceId', 'Factura', 'invoice', true], ['amount', 'Importe recibido (€)', 'number', true], ['date', 'Fecha del cobro', 'date', true], ['method', 'Método', 'select', false, ['Transferencia', 'Efectivo', 'Tarjeta', 'Domiciliación', 'Otro']], ['notes', 'Notas', 'textarea', false, null, 'full']
    ]
  };
  const TYPE_LABEL = { lead: 'lead', client: 'cliente', work: 'obra', task: 'tarea', quote: 'presupuesto', invoice: 'factura', expense: 'gasto', event: 'cita', document: 'documento', team: 'persona', payment: 'cobro' };
  const TYPE_COLLECTION = { lead: 'leads', client: 'clients', work: 'works', task: 'tasks', quote: 'quotes', invoice: 'invoices', expense: 'expenses', event: 'events', document: 'documents', team: 'team', payment: 'payments' };
  const TYPE_TITLE = { lead: 'Lead', client: 'Cliente', work: 'Obra', task: 'Tarea', quote: 'Presupuesto', invoice: 'Factura', expense: 'Gasto', event: 'Cita / evento', document: 'Documento', team: 'Persona del equipo', payment: 'Registrar cobro' };

  function fieldMarkup(spec, value) {
    const [name, label, kind, required, choices, size] = spec;
    const id = 'f-' + name;
    const req = required ? ' required' : '';
    let control = '';
    if (kind === 'textarea') control = '<textarea id="' + id + '" name="' + name + '"' + req + '>' + esc(value || '') + '</textarea>';
    else if (kind === 'language') control = '<select id="' + id + '" name="' + name + '"><option value="">Sin especificar</option>' +
      Object.entries(CONTACT_LANGUAGES).map(([code, label]) => '<option value="' + code + '"' + (value === code ? ' selected' : '') + '>' + label + '</option>').join('') + '</select>';
    else if (kind === 'select') {
      const list = choices || [];
      const selectedValue = name === 'paid' ? (value === true ? 'Pagado' : value === false ? 'Pendiente' : value) : name === 'active' ? (value === false ? 'Inactivo' : value === true ? 'Activo' : value) : value;
      control = '<select id="' + id + '" name="' + name + '"' + req + '>' + (name === 'island' ? '<option value="">Sin especificar</option>' : '') + list.map(x => '<option value="' + esc(x) + '"' + (String(selectedValue == null ? '' : selectedValue) === String(x) ? ' selected' : '') + '>' + esc(x || 'Sin especificar') + '</option>').join('') + '</select>';
    } else if (kind === 'client') control = '<select id="' + id + '" name="' + name + '"' + req + '>' + optionHtml(data.clients, value, 'Selecciona cliente') + '</select>';
    else if (kind === 'work') control = '<select id="' + id + '" name="' + name + '"' + req + '>' + optionHtml(data.works, value, 'Sin obra asociada') + '</select>';
    else if (kind === 'team') control = '<select id="' + id + '" name="' + name + '"' + req + '>' + optionHtml(personOption(), value, 'Sin asignar') + '</select>';
    else if (kind === 'invoice') control = '<select id="' + id + '" name="' + name + '"' + req + '>' + optionHtml(data.invoices, value, 'Selecciona factura') + '</select>';
    else control = '<input id="' + id + '" name="' + name + '" type="' + kind + '" value="' + esc(value == null ? '' : value) + '"' + (kind === 'number' ? name === 'latitude' ? ' step="0.000001" min="-90" max="90"' : name === 'longitude' ? ' step="0.000001" min="-180" max="180"' : ' step="0.01" min="0"' : '') + req + '>';
    return '<div class="field ' + (size || '') + '"><label for="' + id + '">' + esc(label) + '</label>' + control + '</div>';
  }

  function formFieldsMarkup(type, item, specs) {
    const fields = Array.isArray(specs) ? specs : FIELDS[type] || [];
    const coordinates = fields.filter(spec => ['latitude', 'longitude'].includes(spec[0]));
    const standard = fields.filter(spec => !['latitude', 'longitude'].includes(spec[0]));
    const markup = '<div class="fields">' + standard.map(spec => {
      const field = fieldMarkup(spec, item[spec[0]]);
      if (spec[0] !== 'address' || !coordinates.length) return field;
      return '<div class="address-picker full">' + field + '<div class="location-actions">' +
        '<button type="button" class="btn btn-sm" data-action="lookup-address">Buscar dirección</button>' +
        '<button type="button" class="btn btn-sm" data-action="use-current-location">Usar mi ubicación</button>' +
        '<a class="btn btn-sm" href="' + esc(grafcanViewerUrl(item, item.island)) + '" data-address-map target="_blank" rel="noopener">Ver en GRAFCAN ↗</a></div>' +
        '<p class="hint" role="status" data-address-status></p><button type="button" class="btn btn-primary btn-sm" data-address-result hidden></button>' +
        (type === 'work' ? '<label class="work-location-choice"><input type="checkbox" name="separateAddress"' + (item.separateAddress ? ' checked' : '') + '> Esta obra tiene una dirección distinta a la del cliente</label>' : '') +
        ((type === 'work' || type === 'lead' || type === 'client') ? '<small class="hint">La dirección compartida se actualiza al guardar en las fichas vinculadas.</small>' : '') +
        '<small class="hint">Direcciones: <a href="https://www.scne.es/productos.html#CartoCiudad" target="_blank" rel="noopener">CartoCiudad (CC BY 4.0)</a> e ISTAC. Mapa: GRAFCAN.</small></div>';
    }).join('') + '</div>';
    if (!coordinates.length) return markup;
    const hasCoordinates = coordinates.some(spec => item[spec[0]] != null && item[spec[0]] !== '');
    const title = hasCoordinates ? 'Coordenadas guardadas · ajustar manualmente' : 'Ajustar ubicación manualmente (opcional)';
    return markup + '<details class="manual-coordinates"><summary>' + title + '</summary><p class="hint">Puedes ajustar el punto del mapa escribiendo sus coordenadas.</p><div class="fields">' + coordinates.map(spec => fieldMarkup(spec, item[spec[0]])).join('') + '</div></details>';
  }

  async function pickFormLocation(button, useGps) {
    const form = button.form;
    const container = button.closest('.address-picker');
    if (!form || !container) return;
    const address = form.elements.namedItem('address');
    const latitude = form.elements.namedItem('latitude');
    const longitude = form.elements.namedItem('longitude');
    const island = form.elements.namedItem('island');
    const status = $('[data-address-status]', container);
    const resultButton = $('[data-address-result]', container);
    const map = $('[data-address-map]', container);
    const initialAddress = address.value;
    const initialIsland = island?.value || '';
    const initialPoint = [latitude.value, longitude.value];
    const search = initialAddress.trim();
    if (!useGps && !search) {
      status.textContent = 'Escribe la calle, el número y el municipio para buscar.';
      address.focus();
      return;
    }
    const actions = $$('button[data-action]', container);
    actions.forEach(control => { control.disabled = true; });
    resultButton.hidden = true;
    status.textContent = useGps ? 'Buscando tu ubicación…' : 'Buscando la dirección…';
    function applyPoint(coords) {
      [latitude, longitude].forEach((input, index) => {
        input.value = coords[index].toFixed(6);
        input.dataset.inherited = 'false';
      });
      form.dataset.confirmedAddress = address.value;
      form.dataset.confirmedIsland = island?.value || '';
      map.href = grafcanViewerUrl({ latitude: coords[0], longitude: coords[1] }, island?.value);
    }
    try {
      if (useGps && !navigator.geolocation) throw new Error('La ubicación no está disponible en este dispositivo.');
      const result = useGps ? await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(({ coords }) => resolve({
          coords: [coords.latitude, coords.longitude], quality: 'precisión aproximada de ' + Math.round(coords.accuracy) + ' m'
        }), error => reject(new Error(error.code === 1
          ? 'Permite el acceso a la ubicación para usar el GPS.'
          : 'No se pudo obtener tu ubicación. Puedes buscar la dirección o volver a intentarlo.')),
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
      }) : await geocodeCanaryAddress(search, initialIsland);
      if (useGps && !search) {
        const [lat, lon] = result.coords;
        const params = new URLSearchParams({ lat: lat.toFixed(5), lon: lon.toFixed(5) });
        const nearby = await fetchGeocoderJson('https://www.cartociudad.es/geocoder/api/geocoder/reverseGeocode?' + params);
        if (nearby?.type === 'portal' && nearby.address) {
          const street = [nearby.tip_via, nearby.address, nearby.portalNumber].filter(Boolean).join(' ');
          result.label = [street, nearby.muni].filter(Boolean).join(', ');
        }
      }
      if (!form.isConnected) return;
      if (address.value !== initialAddress || (island?.value || '') !== initialIsland ||
          latitude.value !== initialPoint[0] || longitude.value !== initialPoint[1]) {
        status.textContent = 'La ubicación de la ficha cambió. Vuelve a buscar para usar los datos actuales.';
        return;
      }
      if (!siteCoordinates({ latitude: result.coords[0], longitude: result.coords[1] })) throw new Error('No se encontró un punto válido.');
      map.href = grafcanViewerUrl({ latitude: result.coords[0], longitude: result.coords[1] }, initialIsland);
      status.textContent = useGps ? 'Ubicación encontrada · ' + result.quality + (result.label ? '. Dirección cercana: ' + result.label + ' (comprueba el portal).' : '')
        : result.label + ' · ' + result.quality + '. Puedes comprobar el punto en GRAFCAN.';
      resultButton.textContent = useGps ? (result.label ? 'Añadir dirección y punto' : 'Añadir este punto') : 'Usar este resultado';
      resultButton.hidden = false;
      resultButton.onclick = () => {
        if (address.value !== initialAddress || (island?.value || '') !== initialIsland ||
            latitude.value !== initialPoint[0] || longitude.value !== initialPoint[1]) {
          resultButton.hidden = true;
          status.textContent = 'La ubicación de la ficha cambió. Vuelve a buscar.';
          return;
        }
        if (useGps && !search && result.label) {
          address.value = result.label;
          address.dataset.inherited = 'false';
        }
        applyPoint(result.coords);
        resultButton.hidden = true;
        status.textContent = 'Punto añadido. Pulsa Guardar para conservarlo en la ficha.';
      };
    } catch (error) {
      if (form.isConnected) status.textContent = error.message || 'No se pudo buscar la ubicación.';
    } finally {
      actions.forEach(control => { control.disabled = false; });
    }
  }

  function quoteDefaultUnit(category) {
    return ({ 'Mano de obra': 'horas', 'Desplazamiento': 'trayecto', 'Material': 'ud', 'Otros': 'ud' })[category] || 'ud';
  }
  function quoteLineMarkup(item) {
    const category = item.category || 'Mano de obra';
    const unit = item.unit == null ? quoteDefaultUnit(category) : String(item.unit);
    const resolvedUnitCost = quoteUnitCost(item);
    const unitCost = resolvedUnitCost == null ? '' : resolvedUnitCost;
    const lineCostTotal = resolvedUnitCost == null ? null : roundMoney(Math.max(0, num(item.quantity)) * resolvedUnitCost);
    const lineProfit = lineCostTotal == null || item.unitPrice == null || String(item.unitPrice).trim() === '' ? null : roundMoney(quoteLineTotal(item) - lineCostTotal);
    const unitCostSource = quoteUnitCostSource(item);
    const coelcaReference = item.coelcaReference || item.reference || '';
    const priceReference = item.priceReference || '';
    const priceReferenceUrl = item.priceReferenceUrl || '';
    const priceRange = item.priceRange || '';
    const priceReferenceNote = item.priceReferenceNote || '';
    const autoUnit = unit === quoteDefaultUnit(category) ? 'true' : 'false';
    const categories = ['Mano de obra', 'Desplazamiento', 'Material', 'Otros'];
    const lineId = 'quote-line-' + uid();
    return '<article class="quote-line-card" data-quote-line-row><div class="quote-line-grid">' +
      '<div class="field"><label for="' + lineId + '-category">Tipo de partida</label><select id="' + lineId + '-category" data-quote-field="category">' + categories.map(x => '<option' + (x === category ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select></div>' +
      '<div class="field quote-description"><label for="' + lineId + '-description">Descripción</label><input id="' + lineId + '-description" data-quote-field="description" type="text" value="' + esc(item.description || '') + '" placeholder="Ej.: Instalación, desplazamiento a obra, cemento"></div>' +
      '<div class="field quote-description"><label for="' + lineId + '-customer-description">Descripción visible para el cliente</label><input id="' + lineId + '-customer-description" data-quote-field="customerDescription" type="text" value="' + esc(item.customerDescription || '') + '" placeholder="Opcional · texto para el PDF y el enlace"></div>' +
      '<div class="field"><label for="' + lineId + '-quantity">Cantidad</label><input id="' + lineId + '-quantity" data-quote-field="quantity" type="number" min="0.01" step="0.01" value="' + esc(item.quantity == null ? '' : item.quantity) + '" placeholder="0"></div>' +
      '<div class="field"><label for="' + lineId + '-unit">Unidad</label><input id="' + lineId + '-unit" data-quote-field="unit" type="text" data-auto-unit="' + autoUnit + '" value="' + esc(unit) + '" placeholder="horas, km, ud"></div>' +
      '<div class="field"><label for="' + lineId + '-price">Precio de venta / unidad (€)</label><input id="' + lineId + '-price" data-quote-field="unitPrice" type="text" inputmode="decimal" autocomplete="off" value="' + esc(item.unitPrice == null ? '' : item.unitPrice) + '" placeholder="0,00"></div>' +
      '<div class="field quote-line-cost-field"><label for="' + lineId + '-cost">Coste de compra / unidad (€)</label><input id="' + lineId + '-cost" data-quote-field="unitCost" type="text" inputmode="decimal" autocomplete="off" value="' + esc(unitCost) + '" placeholder="Coste Coelca"><span class="hint">' + esc(unitCostSource ? 'Fuente: ' + unitCostSource + '. Solo para tu margen; no se comparte.' : 'Coste Coelca o de otro proveedor; solo interno.') + '</span></div>' +
      '<div class="quote-line-total-wrap"><span>Venta de la partida</span><strong data-quote-line-total>0,00 €</strong><span>Coste total</span><strong data-quote-line-cost>' + (lineCostTotal == null ? 'Pendiente' : esc(money(lineCostTotal))) + '</strong><span>Beneficio bruto</span><strong data-quote-line-profit>' + (lineProfit == null ? 'Pendiente' : esc(money(lineProfit))) + '</strong></div>' +
      '</div><div class="quote-line-actions"><span class="muted small">Cantidad × precio de venta. El coste de Coelca y el beneficio son solo internos.</span>' + (priceReference ? '<small class="quote-line-reference">Referencia ' + esc(priceRange ? priceRange + ' · ' : '') + (priceReferenceUrl ? '<a href="' + esc(safeHref(priceReferenceUrl)) + '" target="_blank" rel="noopener">' + esc(priceReference) + ' ↗</a>' : esc(priceReference)) + (priceReferenceNote ? ' · ' + esc(priceReferenceNote) : '') + '</small>' : '') + '<button type="button" class="tiny-btn" data-action="save-quote-line-to-catalog">Guardar en mi catálogo</button><button type="button" class="tiny-btn danger" data-action="remove-quote-line" aria-label="Quitar esta partida">Quitar partida</button></div><input type="hidden" data-quote-field="unitCostSource" value="' + esc(unitCostSource) + '"><input type="hidden" data-quote-field="coelcaReference" value="' + esc(coelcaReference) + '"><input type="hidden" data-quote-field="priceReference" value="' + esc(priceReference) + '"><input type="hidden" data-quote-field="priceReferenceUrl" value="' + esc(priceReferenceUrl) + '"><input type="hidden" data-quote-field="priceRange" value="' + esc(priceRange) + '"><input type="hidden" data-quote-field="priceReferenceNote" value="' + esc(priceReferenceNote) + '"></article>';
  }
  function quoteItemsForForm(item) {
    if (Array.isArray(item.items) && item.items.length) return clone(item.items).map(line => {
      if (line.unitCost != null && String(line.unitCost).trim() !== '') return line;
      const cost = quoteUnitCost(line);
      return cost == null ? line : Object.assign({}, line, { unitCost: cost, unitCostSource: quoteUnitCostSource(line) });
    });
    if (num(item.amount) > 0) return [{ category: 'Otros', description: item.title || 'Importe anterior sin desglose', quantity: 1, unit: 'servicio', unitPrice: num(item.amount) }];
    return [{ category: 'Mano de obra', description: '', quantity: '', unit: 'horas', unitPrice: '' }];
  }
  function quoteEditorMarkup(items, includeCatalog, workId) {
    const summary = '<div class="quote-summary"><div><span>Base imponible</span><strong data-quote-base>0,00 €</strong></div><div><span>IGIC (<b data-quote-tax-rate>7</b> %)</span><strong data-quote-tax>0,00 €</strong></div><div class="quote-summary-total"><span>Total</span><strong data-quote-total>0,00 €</strong></div></div>';
    const lines = '<div class="quote-line-list" data-quote-line-list>' + (items || []).map(quoteLineMarkup).join('') + '</div>';
    const add = '<button type="button" class="btn btn-sm" data-action="add-quote-line">Añadir partida</button>';
    if (!includeCatalog) {
      return '<section class="quote-editor"><div class="card-head"><h3>Desglose de la factura</h3>' + add + '</div>' + lines + summary + quoteProfitSummaryMarkup() + '<p class="modal-note">Los costes internos y el margen son privados.</p></section>';
    }
    return '<section class="quote-editor" aria-labelledby="quote-items-heading">' +
      '<div class="card-head"><div><h3 id="quote-items-heading">2. Partidas</h3><p>Indica qué vas a cobrar, cuántas unidades y a qué precio.</p></div></div>' +
      '<div class="quote-section-actions" role="group" aria-label="Ir a una sección del presupuesto">' +
      '<button type="button" class="btn btn-sm" data-action="quote-jump" data-section="quote-catalog-heading">Catálogo</button>' +
      '<button type="button" class="btn btn-sm" data-action="quote-jump" data-section="quote-solar-heading">Desglose solar</button>' +
      '<button type="button" class="btn btn-sm" data-action="quote-jump" data-section="quote-reference-heading">Referencias de precios</button>' +
      '<button type="button" class="btn btn-sm" data-action="quote-jump" data-section="quote-lines-heading">Mis partidas</button>' +
      '</div>' + quoteCatalogMarkup(workId) +
      '<h3 id="quote-lines-heading" tabindex="-1">Partidas de este presupuesto</h3>' +
      lines + '<div class="quote-add-row">' + add + '</div>' +
      '<h3>3. Revisar el total</h3>' + summary + quoteProfitSummaryMarkup() + '</section>';
  }

  function quoteDraftKey(form) {
    return 'gestion-clientes.quote-draft.' + (form.dataset.id || 'new');
  }

  function wireQuoteDraft(form, original) {
    const key = quoteDraftKey(form);
    const list = $('[data-quote-line-list]', form);
    const snapshot = () => ({
      base: original?.updatedAt || '',
      fields: Object.fromEntries(new FormData(form)),
      lines: Array.from(list.children, row => Object.fromEntries(
        $$('[data-quote-field]', row).map(input => [input.dataset.quoteField, input.value])))
    });
    let draft;
    try { draft = JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) { /* Storage is optional. */ }
    if (draft && Array.isArray(draft.lines) && draft.fields && draft.base === (original?.updatedAt || '')) {
      const notice = document.createElement('div');
      notice.className = 'context-panel';
      notice.innerHTML = '<p>Hay un borrador guardado en este dispositivo.</p><button type="button" class="btn btn-sm">Recuperar borrador</button>';
      $('.modal-body', form).prepend(notice);
      $('button', notice).addEventListener('click', () => {
        for (const [name, value] of Object.entries(draft.fields)) {
          const input = form.elements.namedItem(name);
          if (input) input.value = value;
        }
        list.innerHTML = draft.lines.map(quoteLineMarkup).join('');
        updateQuoteTotals(form);
        notice.remove();
      });
    }
    const save = () => {
      try { localStorage.setItem(key, JSON.stringify(snapshot())); } catch (_) { /* Editing still works. */ }
    };
    form.addEventListener('input', event => { if (event.target.name || event.target.dataset.quoteField) save(); });
    new MutationObserver(save).observe(list, { childList: true });
  }

  function quoteFormMarkup(item) {
    const fields = FIELDS.quote;
    const basic = ['clientId', 'title', 'workId', 'sendBy'].map(name => fields.find(field => field[0] === name));
    const options = fields.filter(field => !basic.includes(field));
    return '<section aria-labelledby="quote-client-heading"><h3 id="quote-client-heading">1. Cliente y trabajo</h3>' +
      formFieldsMarkup('quote', item, basic) + '</section>' +
      '<details class="quote-options"><summary>Fecha, IGIC, condiciones y notas</summary>' +
      formFieldsMarkup('quote', item, options) + '</details>' +
      quoteEditorMarkup(item.items, true, item.workId);
  }

  function quotePowerForWork(workId) {
    const work = data.works.find(row => row.id === workId);
    const study = work && work.solarStudy || {};
    const config = study.config || (study.result && study.result.config) || {};
    return num(config.peakPower);
  }
  function quoteCatalogMarkup(workId) {
    const initialPower = quotePowerForWork(workId) || 5;
    const personalCount = (data.company.quoteCatalog || []).length;
    const coelcaCount = (data.company.coelcaCatalog || []).length;
    const allCount = SOLAR_QUOTE_CATALOG.length + personalCount + coelcaCount;
    return '<section class="quote-catalog" aria-label="Catálogo fotovoltaico de partidas"><div class="quote-catalog-head"><div><p class="eyebrow">CATÁLOGO FOTOVOLTAICO</p><strong id="quote-catalog-heading" tabindex="-1">Partidas preparadas para tus presupuestos</strong><p>Selecciona productos sueltos o genera un desglose inicial desde los kWp de PVGIS. Los artículos importados de Coelca ya incluyen tu coste de compra.</p></div><span class="quote-catalog-count">' + allCount + ' partidas</span></div>' +
      '<div class="solar-bundle-tools"><div><p class="eyebrow">GENERADOR DE DESGLOSE</p><strong id="quote-solar-heading" tabindex="-1">Generar desglose solar</strong><p>Usa la potencia del estudio PVGIS asociado a la obra. Si no hay estudio, parte de 5 kWp. Las cantidades se pueden cambiar.</p></div><div class="solar-bundle-fields"><div class="field"><label>Potencia FV (kWp)</label><input type="number" min="1" max="20" step="0.1" value="' + esc(initialPower) + '" data-solar-bundle-power></div><div class="field"><label>Inversor</label><select data-solar-bundle-inverter><option value="hybrid" selected>Híbrido (preparado para batería)</option><option value="string">String (sin batería)</option></select></div><div class="field"><label>Cubierta</label><select data-solar-bundle-roof><option value="tile" selected>Teja</option><option value="flat">Plana lastrada</option><option value="sheet">Chapa / sándwich</option><option value="slate">Pizarra / teja especial</option><option value="carport">Pérgola / marquesina</option></select></div><div class="field"><label>Batería</label><select data-solar-bundle-battery><option value="0" selected>Sin batería</option><option value="5">5 kWh</option><option value="10">10 kWh</option><option value="15">15 kWh</option></select></div></div><button type="button" class="btn btn-primary btn-sm" data-action="add-solar-quote-bundle">＋ Añadir desglose FV sugerido</button></div>' +
      '<div class="quote-catalog-tools"><div class="field"><label for="quote-catalog-search">Buscar partidas</label><input id="quote-catalog-search" type="search" data-catalog-search placeholder="Panel, inversor, batería, cable, hora, IGIC…" autocomplete="off"></div><div class="field"><label for="quote-catalog-group">Ver por grupo</label><select id="quote-catalog-group" data-catalog-group><option value="todas" selected>Todo el catálogo (' + allCount + ')</option><option value="frecuentes">Más utilizadas</option><option value="kits">Kits llave en mano</option><option value="modulos">Paneles</option><option value="inversores">Inversores y optimizadores</option><option value="baterias">Baterías y almacenamiento</option><option value="estructuras">Estructuras y cubiertas</option><option value="electricos">Cableado, cuadros y protecciones</option><option value="equipos">Cargadores y gestión energética</option><option value="montaje">Mano de obra y medios auxiliares</option><option value="gestion">Desplazamientos y trámites</option><option value="mantenimiento">Mantenimiento y postventa</option><option value="obramat">OBRAMAT · Canarias (IGIC)</option><option value="coelca">Costes importados de Coelca (' + coelcaCount + ')</option><option value="personal">Mis partidas guardadas (' + personalCount + ')</option></select></div></div><div class="quote-catalog-status"><strong data-catalog-result-count role="status" aria-live="polite"></strong><button type="button" class="btn btn-sm btn-primary" data-action="show-all-quote-catalog">Mostrar todas (' + allCount + ')</button></div><p class="quote-catalog-warning" data-catalog-warning hidden>Este pack llave en mano incluye el suministro y los trabajos habituales. No lo combines con esas mismas partidas desglosadas.</p><div class="quote-catalog-results" data-catalog-results></div><div class="quote-catalog-footer"><h4 id="quote-reference-heading" tabindex="-1">Referencias de precios</h4><p>Los costes de compra Coelca se importan desde tu tarifa o factura, se guardan aparte del precio de venta y se reutilizan aquí. Consulta las fuentes para revisar tus precios.</p><div class="quote-source-links"><a href="' + esc(SOLAR_PRICE_SOURCES.canary.url) + '" target="_blank" rel="noopener">precios publicados en Canarias</a><a href="' + esc(SOLAR_PRICE_SOURCES.market.url) + '" target="_blank" rel="noopener">Desglose FV</a><a href="' + esc(SOLAR_PRICE_SOURCES.preoc.url) + '" target="_blank" rel="noopener">PREOC</a><a href="' + esc(SOLAR_PRICE_SOURCES.cype.url) + '" target="_blank" rel="noopener">CYPE</a><a href="' + esc(SOLAR_PRICE_SOURCES.ciec.url) + '" target="_blank" rel="noopener">CIEC Canarias 2026</a></div><p>Los precios son orientativos. CYPE muestra coste directo: indica tu precio de venta. Revisa las cantidades sugeridas, la cubierta, los recorridos, el stock, el transporte y el IGIC. Si usas un kit llave en mano, evita añadir de nuevo los trabajos que ya incluye.</p></div></section>';
  }
  function quoteCatalogItems() {
    const personal = (data.company.quoteCatalog || []).map(item => Object.assign({}, item, { group: 'personal', personal: true, source: 'custom' }));
    const coelca = (data.company.coelcaCatalog || []).map(item => Object.assign({}, item, { group: 'coelca', category: item.category || 'Material', personal: false, source: 'coelca', unitPrice: 0, costOnly: true, sourceNote: 'Coste de compra importado de Coelca. Indica el precio de venta al cliente.' }));
    return SOLAR_QUOTE_CATALOG.concat(personal, coelca);
  }
  function customCatalogPriceFor(item) {
    if (item && item.personal) return item;
    return (data.company.quoteCatalog || []).find(saved => normalizeSearchText(saved.description) === normalizeSearchText(item.description) && normalizeSearchText(saved.unit) === normalizeSearchText(item.unit)) || null;
  }
  function catalogEffectivePrice(item) {
    const saved = customCatalogPriceFor(item);
    if (!saved && item && item.costOnly) return quoteUnitCost(item) == null ? num(item.unitPrice) : quoteUnitCost(item);
    return saved ? num(saved.unitPrice) : num(item.unitPrice);
  }
  function quoteCatalogCardMarkup(item) {
    const source = Object.assign({}, SOLAR_PRICE_SOURCES[item.source], item.sourceUrl ? { url: item.sourceUrl } : {});
    const savedPrice = customCatalogPriceFor(item);
    const costOnly = !!(item.costOnly && !savedPrice);
    const sourceLabel = savedPrice ? 'Tu tarifa guardada aplicada' : source.label || 'Precio de referencia';
    return '<article class="quote-catalog-card"><div class="quote-catalog-card-copy"><span class="quote-catalog-type">' + esc(item.category) + '</span><strong>' + esc(item.description) + '</strong><small>' + esc(item.range || item.sourceCode || (item.reference ? 'Ref. Coelca ' + item.reference : '')) + '</small></div><div class="quote-catalog-card-bottom"><div><strong>' + esc(money(catalogEffectivePrice(item))) + '</strong><span>' + (costOnly ? (item.source === 'coelca' ? 'coste Coelca / ' : 'coste directo / ') + esc(item.unit) : 'por ' + esc(item.unit)) + '</span></div><button type="button" class="btn btn-sm btn-primary" data-action="add-catalog-quote-line" data-catalog-id="' + esc(item.id) + '">' + (costOnly ? 'Añadir coste' : 'Añadir') + '</button></div><small class="quote-catalog-source">' + (savedPrice ? esc(sourceLabel) + (source.url ? ' · referencia: <a href="' + esc(source.url) + '" target="_blank" rel="noopener">' + esc(source.label || 'precio de referencia') + ' ↗</a>' : '') : source.url ? '<a href="' + esc(source.url) + '" target="_blank" rel="noopener">' + esc(source.label) + ' ↗</a>' : esc(sourceLabel)) + (item.sourceNote ? ' · ' + esc(item.sourceNote) : '') + '</small>' + (item.personal ? '<button type="button" class="tiny-btn danger" data-action="remove-saved-quote-catalog-item" data-catalog-id="' + esc(item.id) + '">Quitar de mi catálogo</button>' : '') + '</article>';
  }
  function renderQuoteCatalog(form) {
    const results = $('[data-catalog-results]', form);
    if (!results) return;
    const group = ($('[data-catalog-group]', form) || {}).value || 'todas';
    const search = normalizeSearchText(($('[data-catalog-search]', form) || {}).value || '');
    const allItems = quoteCatalogItems();
    const featuredIds = ['kit-3kwp', 'kit-5kwp', 'kit-5kwp-battery', 'panel-tier1', 'inverter-hybrid', 'battery-5kwh', 'structure-tile', 'protection-kit-1ph', 'cable-set-kwp', 'smart-meter', 'wiring-protection', 'mounting-labor', 'legalization', 'travel-visit'];
    const items = allItems.filter(item => {
      const inGroup = group === 'todas' || item.group === group || (group === 'frecuentes' && (item.featured || featuredIds.includes(item.id))) || (group === 'personal' && item.personal) || (group === 'obramat' && item.source === 'obramat');
      const haystack = normalizeSearchText([item.description, item.category, item.unit, item.range, item.sourceNote, item.source, item.sourceCode, item.reference].join(' '));
      return inGroup && (!search || haystack.includes(search));
    });
    results.innerHTML = items.length ? items.map(quoteCatalogCardMarkup).join('') : '<p class="quote-catalog-empty">No hay partidas en este grupo todavía. Añade una partida a mano y pulsa «Guardar en mi catálogo» para reutilizarla en próximos presupuestos.</p>';
    const resultCount = $('[data-catalog-result-count]', form);
    if (resultCount) resultCount.textContent = 'Mostrando ' + items.length + ' de ' + allItems.length + ' partidas';
    const warning = $('[data-catalog-warning]', form);
    if (warning) warning.hidden = group !== 'kits' && !items.some(item => item.group === 'kits');
  }
  function suggestedCatalogQuantity(item, form, powerOverride) {
    const workId = ($('[name="workId"]', form) || {}).value;
    const power = num(powerOverride) || quotePowerForWork(workId);
    if (item.quantityRule === 'panels' && power > 0) return Math.max(1, Math.ceil(power * 1000 / (num(item.panelWp) || 450)));
    if (item.quantityRule === 'panelKits4' && power > 0) return Math.max(1, Math.ceil(Math.ceil(power * 1000 / (num(item.panelWp) || 450)) / 4));
    if (item.quantityRule === 'kwp' && power > 0) return Math.round(power * 100) / 100;
    return item.defaultQuantity || 1;
  }
  function catalogLineForItem(item, form, quantity) {
    const source = Object.assign({}, SOLAR_PRICE_SOURCES[item.source], item.sourceUrl ? { url: item.sourceUrl } : {});
    const saved = customCatalogPriceFor(item);
    const costOnly = !!(item.costOnly && !saved);
    const currentSupplierCost = item.source === 'coelca' ? quoteUnitCost(item) : null;
    const normalizedDescription = normalizeSearchText(item.description || '');
    const laborCost = normalizedDescription.includes('oficial de 1 electricista') || normalizedDescription.includes('oficial 1 electricista')
      ? data.company.laborOfficialCost : normalizedDescription.includes('ayudante electricista') ? data.company.laborHelperCost : '';
    const configuredLaborCost = laborCost !== '' && laborCost != null ? Math.max(0, num(laborCost)) : null;
    const suggestedQuantity = item.quantityRule ? suggestedCatalogQuantity(item, form) : saved && saved.defaultQuantity || item.defaultQuantity || 1;
    const unitCost = currentSupplierCost != null ? currentSupplierCost : saved && saved.unitCost != null ? saved.unitCost : configuredLaborCost != null ? configuredLaborCost : quoteUnitCost(item);
    const unitCostSource = currentSupplierCost != null ? quoteUnitCostSource(item) : saved && saved.unitCostSource || (configuredLaborCost != null ? 'Coste horario real configurado por la empresa' : quoteUnitCostSource(item) || (costOnly ? source.label || 'Coste directo de referencia' : ''));
    return { category: item.category || 'Otros', description: item.description, customerDescription: saved?.customerDescription || item.customerDescription || '', quantity: quantity == null ? suggestedQuantity : quantity, unit: item.unit || 'ud', unitPrice: costOnly ? '' : catalogEffectivePrice(item), unitCost, unitCostSource, coelcaReference: item.reference || '', priceReference: saved ? 'Mi tarifa guardada' : source.label || '', priceReferenceUrl: source.url || '', priceRange: saved ? '' : item.range || '', priceReferenceNote: costOnly ? (item.sourceNote || 'Coste directo de referencia.') + ' Indica el precio de venta que cobrarás al cliente.' : saved ? 'Se ha aplicado tu precio de venta guardado; el coste se conserva para calcular el margen.' : item.sourceNote || '' };
  }
  function addCatalogQuoteLine(form, catalogId) {
    if (!form) return;
    const item = quoteCatalogItems().find(entry => entry.id === catalogId);
    const list = $('[data-quote-line-list]', form);
    if (!item || !list) return;
    const line = catalogLineForItem(item, form);
    const blank = Array.from(list.children).find(row => !($('[data-quote-field="description"]', row) || {}).value && !($('[data-quote-field="quantity"]', row) || {}).value && !($('[data-quote-field="unitPrice"]', row) || {}).value);
    if (blank) blank.outerHTML = quoteLineMarkup(line);
    else list.insertAdjacentHTML('beforeend', quoteLineMarkup(line));
    updateQuoteTotals(form);
    toast('Partida añadida al desglose.', 'good');
  }
  function addSolarQuoteBundle(form) {
    const list = form && $('[data-quote-line-list]', form);
    if (!list) return;
    const power = num(($('[data-solar-bundle-power]', form) || {}).value);
    if (power < 1 || power > 20) return toast('El desglose automático admite instalaciones de 1 a 20 kWp. Para potencias mayores, usa las partidas del catálogo.', 'bad');
    const batteryKwh = num(($('[data-solar-bundle-battery]', form) || {}).value);
    const inverterType = batteryKwh > 0 ? 'hybrid' : (($('[data-solar-bundle-inverter]', form) || {}).value || 'hybrid');
    const inverterPower = [3, 5, 8, 10, 15, 20].find(value => value >= power) || 20;
    const inverterId = inverterType === 'hybrid' ? (inverterPower === 5 ? 'inverter-hybrid' : 'inverter-hybrid-' + inverterPower) : (inverterPower === 5 ? 'inverter-string' : 'inverter-string-' + inverterPower);
    const roofId = ({ tile: 'structure-tile', flat: 'structure-flat', sheet: 'structure-sheet', slate: 'structure-slate', carport: 'structure-carport' })[($('[data-solar-bundle-roof]', form) || {}).value] || 'structure-tile';
    const singlePhase = inverterPower <= 5;
    const panelCount = Math.ceil(power * 1000 / 450);
    const definitions = [
      ['panel-tier1', panelCount], [inverterId, 1], [roofId, panelCount],
      ['cable-set-kwp', power], [singlePhase ? 'protection-kit-1ph' : 'protection-kit-3ph', 1],
      ['grounding-kit', 1], ['smart-meter', 1], ['mounting-labor', power],
      [power <= 10 ? 'legalization' : 'technical-project-10kw', 1], ['travel-visit', 1]
    ];
    if (batteryKwh > 0) definitions.splice(6, 0, ['battery-supply-5kwh', Math.ceil(batteryKwh / 5)], ['battery-retrofit-labor', 1]);
    const existingItems = Array.from(list.children).filter(row => ($('[data-quote-field="description"]', row) || {}).value || ($('[data-quote-field="quantity"]', row) || {}).value || ($('[data-quote-field="unitPrice"]', row) || {}).value);
    if (!existingItems.length) list.innerHTML = '';
    const lines = definitions.map(([id, quantity]) => {
      const item = SOLAR_QUOTE_CATALOG.find(entry => entry.id === id);
      return item ? quoteLineMarkup(catalogLineForItem(item, form, quantity)) : '';
    }).join('');
    list.insertAdjacentHTML('beforeend', lines);
    updateQuoteTotals(form);
    toast('Desglose FV sugerido añadido: ' + panelCount + ' paneles para ' + solarNumber(power) + ' kWp. Revisa cada cantidad y precio.', 'good');
  }
  function saveQuoteLineToCatalog(form, row) {
    if (!form || !row) return;
    const category = ($('[data-quote-field="category"]', row) || {}).value || 'Otros';
    const description = (($('[data-quote-field="description"]', row) || {}).value || '').trim();
    const unit = (($('[data-quote-field="unit"]', row) || {}).value || '').trim();
    const priceRaw = (($('[data-quote-field="unitPrice"]', row) || {}).value || '').trim();
    const costRaw = (($('[data-quote-field="unitCost"]', row) || {}).value || '').trim();
    const quantity = num(($('[data-quote-field="quantity"]', row) || {}).value) || 1;
    if (!description || !unit || !priceRaw || num(priceRaw) < 0) return toast('Completa descripción, unidad y precio antes de guardar esta partida.', 'bad');
    const saved = (data.company.quoteCatalog || []).slice();
    const existing = saved.find(item => normalizeSearchText(item.description) === normalizeSearchText(description) && normalizeSearchText(item.unit) === normalizeSearchText(unit));
    const catalogItem = { id: existing && existing.id || 'personal-' + uid(), group: 'personal', personal: true, category, description, customerDescription: $('[data-quote-field="customerDescription"]', row).value.trim(), unit, unitPrice: num(priceRaw), unitCost: costRaw === '' ? null : num(costRaw), unitCostSource: ($('[data-quote-field="unitCostSource"]', row) || {}).value || '', defaultQuantity: quantity, source: 'custom', sourceNote: 'Tarifa guardada por la empresa. Puedes editar el precio de venta y el coste de compra en cada presupuesto.' };
    if (!commitChange(() => {
      const current = data.company.quoteCatalog || [];
      const index = current.findIndex(item => item.id === catalogItem.id);
      if (index >= 0) current[index] = catalogItem; else current.push(catalogItem);
      data.company.quoteCatalog = current;
      data._meta.companyUpdated = Date.now();
    })) return;
    const group = $('[data-catalog-group]', form);
    const search = $('[data-catalog-search]', form);
    if (group) group.value = 'personal';
    if (search) search.value = '';
    renderQuoteCatalog(form);
    toast(existing ? 'Tarifa actualizada en tu catálogo.' : 'Partida guardada para próximos presupuestos.', 'good');
  }
  function removeSavedQuoteCatalogItem(catalogId, form) {
    const item = (data.company.quoteCatalog || []).find(entry => entry.id === catalogId);
    if (!item || !confirm('¿Quitar «' + item.description + '» de tus partidas guardadas? Los presupuestos ya creados no cambiarán.')) return;
    if (!commitChange(() => { data.company.quoteCatalog = (data.company.quoteCatalog || []).filter(entry => entry.id !== catalogId); data._meta.companyUpdated = Date.now(); })) return;
    if (form) renderQuoteCatalog(form);
    toast('Partida quitada de tu catálogo.', 'good');
  }
  function quoteItemsFromForm(form) {
    const items = [];
    let incomplete = false;
    $$('.quote-line-card', form).forEach(row => {
      const category = $('[data-quote-field="category"]', row).value;
      const description = $('[data-quote-field="description"]', row).value.trim();
      const customerDescription = $('[data-quote-field="customerDescription"]', row).value.trim();
      const quantityRaw = $('[data-quote-field="quantity"]', row).value.trim();
      const unit = $('[data-quote-field="unit"]', row).value.trim();
      const priceRaw = $('[data-quote-field="unitPrice"]', row).value.trim();
      const costRaw = String(($('[data-quote-field="unitCost"]', row) || {}).value || '').trim();
      if (!description && !quantityRaw && !priceRaw && !costRaw) return;
      const quantity = num(quantityRaw);
      const unitPrice = parsedNumber(priceRaw);
      const unitCost = costRaw === '' ? null : parsedNumber(costRaw);
      if (!description || !quantityRaw || !unit || !priceRaw || quantity <= 0 || unitPrice == null || unitPrice < 0 || (costRaw !== '' && (unitCost == null || unitCost < 0))) { incomplete = true; return; }
      items.push({ category, description, customerDescription, quantity, unit, unitPrice, unitCost, unitCostSource: ($('[data-quote-field="unitCostSource"]', row) || {}).value || '', coelcaReference: ($('[data-quote-field="coelcaReference"]', row) || {}).value || '', priceReference: ($('[data-quote-field="priceReference"]', row) || {}).value || '', priceReferenceUrl: ($('[data-quote-field="priceReferenceUrl"]', row) || {}).value || '', priceRange: ($('[data-quote-field="priceRange"]', row) || {}).value || '', priceReferenceNote: ($('[data-quote-field="priceReferenceNote"]', row) || {}).value || '' });
    });
    if (incomplete) return { error: 'Revisa cada partida: usa importes válidos (por ejemplo, 1.234,50), una cantidad mayor que cero y completa descripción, unidad y precio de venta.' };
    if (!items.length) return { error: 'Añade al menos una partida detallada al presupuesto.' };
    return { items };
  }
  function updateQuoteTotals(form) {
    if (!form) return;
    const rate = Math.max(0, num(($('[name="taxRate"]', form) || {}).value));
    let base = 0;
    const profitLines = [];
    $$('.quote-line-card', form).forEach(row => {
      const description = ($('[data-quote-field="description"]', row) || {}).value || '';
      const quantityRaw = ($('[data-quote-field="quantity"]', row) || {}).value || '';
      const unit = ($('[data-quote-field="unit"]', row) || {}).value || '';
      const priceRaw = ($('[data-quote-field="unitPrice"]', row) || {}).value || '';
      const costRaw = ($('[data-quote-field="unitCost"]', row) || {}).value || '';
      const quantity = Math.max(0, num(($('[data-quote-field="quantity"]', row) || {}).value));
      const parsedPrice = parsedNumber(priceRaw);
      const parsedCost = String(costRaw).trim() ? parsedNumber(costRaw) : null;
      const invalidPrice = !!String(priceRaw).trim() && parsedPrice == null;
      const invalidCost = !!String(costRaw).trim() && parsedCost == null;
      const price = Math.max(0, parsedPrice == null ? 0 : parsedPrice);
      const lineTotal = quoteLineTotal({ quantity, unitPrice: price });
      const unitCost = invalidCost ? null : quoteUnitCost({ description, quantity, unit, unitCost: parsedCost });
      const lineCost = unitCost == null ? null : roundMoney(quantity * unitCost);
      const lineProfit = lineCost == null || parsedPrice == null ? null : roundMoney(lineTotal - lineCost);
      base += lineTotal;
      if (String(description).trim() || String(quantityRaw).trim() || String(priceRaw).trim() || String(costRaw).trim()) {
        profitLines.push({ description, quantity: quantityRaw, unit, unitPrice: parsedPrice, unitCost: invalidCost ? null : parsedCost, invalidPrice, invalidCost });
      }
      const totalLabel = $('[data-quote-line-total]', row);
      if (totalLabel) totalLabel.textContent = money(lineTotal);
      const costLabel = $('[data-quote-line-cost]', row);
      if (costLabel) costLabel.textContent = lineCost == null ? 'Pendiente' : money(lineCost);
      const profitLabel = $('[data-quote-line-profit]', row);
      if (profitLabel) {
        profitLabel.textContent = lineProfit == null ? 'Pendiente' : money(lineProfit);
        profitLabel.dataset.state = lineProfit == null ? 'pending' : lineProfit < 0 ? 'loss' : 'profit';
      }
    });
    base = roundMoney(base);
    const tax = roundMoney(base * rate / 100);
    const baseLabel = $('[data-quote-base]', form);
    const taxLabel = $('[data-quote-tax]', form);
    const totalLabel = $('[data-quote-total]', form);
    const rateLabel = $('[data-quote-tax-rate]', form);
    if (baseLabel) baseLabel.textContent = money(base);
    if (taxLabel) taxLabel.textContent = money(tax);
    if (totalLabel) totalLabel.textContent = money(base + tax);
    const stickyTotal = $('[data-quote-footer-total]', form);
    if (stickyTotal) stickyTotal.textContent = money(base + tax);
    if (rateLabel) rateLabel.textContent = String(rate).replace('.', ',');
    updateQuoteProfitSummary($('[data-quote-profit-summary]', form), quoteProfitStats(profitLines, base));
  }
  function addQuoteLine(form) {
    const list = $('[data-quote-line-list]', form);
    if (!list) return;
    list.insertAdjacentHTML('beforeend', quoteLineMarkup({ category: 'Otros', description: '', quantity: '', unit: 'ud', unitPrice: '' }));
    updateQuoteTotals(form);
    const description = $('[data-quote-field="description"]', list.lastElementChild);
    if (description) description.focus();
  }

  function openForm(type, id, preset) {
    const collection = TYPE_COLLECTION[type];
    if (!collection || !FIELDS[type]) return;
    if (!id && ['work', 'quote', 'invoice'].includes(type) && !data.clients.length) {
      toast('Primero crea un cliente o convierte un lead para poder vincular este registro.', 'bad');
      setView('clients');
      openForm('client');
      return;
    }
    const old = id ? data[collection].find(x => x.id === id) : null;
    const item = Object.assign({}, old || {}, preset || {});
    if (!old) {
      if (['quote', 'invoice'].includes(type)) { item.date = item.date || today; item.taxRate = item.taxRate == null ? data.company.taxRate : item.taxRate; item.status = item.status || (type === 'quote' ? 'Borrador' : 'Borrador'); }
      if (type === 'lead') item.stage = item.stage || 'Nuevo';
      if (type === 'work') { item.status = item.status || 'Pendiente'; item.progress = 0; }
      if (type === 'task') { item.status = item.status || 'Pendiente'; item.priority = item.priority || 'Media'; item.category = item.category || 'General'; }
      if (type === 'expense') { item.date = item.date || today; item.paid = item.paid || 'Pendiente'; }
      if (type === 'event' || type === 'payment') item.date = item.date || today;
      if (type === 'team') item.active = true;
    }
    if (type === 'quote') item.items = quoteItemsForForm(item);
    const hasDetailedLines = type === 'quote' || (type === 'invoice' && Array.isArray(item.items) && item.items.length > 0);
    const fieldContent = type === 'quote' ? quoteFormMarkup(item) : hasDetailedLines
      ? formFieldsMarkup(type, item, FIELDS[type].filter(s => !['amount', 'notes'].includes(s[0]))) + quoteEditorMarkup(item.items, type === 'quote', item.workId) + formFieldsMarkup(type, item, FIELDS[type].filter(s => s[0] === 'notes'))
      : formFieldsMarkup(type, item, FIELDS[type]);
    const documentFields = type === 'document' ? attachmentForm(item) : '';
    const title = id ? 'Editar ' + TYPE_LABEL[type] : TYPE_TITLE[type];
    const form = '<div class="modal-backdrop" data-action="backdrop"><section class="modal' + (type === 'quote' ? ' quote-form-modal' : '') + '" role="dialog" aria-modal="true" aria-labelledby="form-title"><div class="modal-head"><h2 id="form-title">' + esc(title) + '</h2><button class="close-btn" data-action="close-modal" aria-label="Cerrar">×</button></div><form id="entity-form" data-type="' + type + '" data-id="' + esc(id || '') + '"><div class="modal-body">' + (type === 'quote' ? '' : '<p class="modal-note">Los campos marcados son necesarios para guardar el registro.</p>') + documentFields + fieldContent + '</div><div class="modal-foot"><div>' + (id ? '<button type="button" class="btn btn-danger btn-sm" data-action="delete" data-type="' + type + '" data-id="' + esc(id) + '">Eliminar</button>' : '') + '</div>' + (type === 'quote' ? '<p class="quote-footer-total"><span>Total con impuestos</span><strong data-quote-footer-total>0,00 €</strong></p>' : '') + '<div><button type="button" class="btn" data-action="close-modal">Cancelar</button><button type="submit" class="btn btn-primary">' + (type === 'quote' ? 'Guardar presupuesto' : 'Guardar') + '</button></div></div></form></section></div>';
    $('#modal-root').innerHTML = form;
    if (type === 'quote') {
      $('#entity-form').addEventListener('invalid', event => {
        const options = event.target.closest('details');
        if (options) options.open = true;
      }, true);
    }
    if (type === 'document') {
      const inputs = [$('#document-file'), $('#document-camera')];
      const bridge = window.AndroidBridge;
      if (typeof bridge?.requestCameraCapture === 'function') {
        for (const input of inputs) input.addEventListener('click', () => bridge.requestCameraCapture(input.id === 'document-camera'));
      }
      for (const input of inputs) input.addEventListener('change', () => {
        const file = input.files[0];
        if (!file) return;
        inputs.find(other => other !== input).value = '';
        const name = $('#entity-form [name="title"]');
        if (!name.value.trim()) name.value = file.name.replace(/\.[^.]+$/, '');
      });
    }
    if (!old && preset) ['island', 'address', 'latitude', 'longitude', 'clientId'].forEach(name => {
      const input = $('[name="' + name + '"]', $('#entity-form'));
      if (input && preset[name] != null && preset[name] !== '') input.dataset.inherited = 'true';
    });
    if (old && ['work', 'event'].includes(type)) {
      const linkedWork = type === 'event' ? data.works.find(work => work.id === old.workId) : null;
      const linkedClient = data.clients.find(client => client.id === (type === 'work' ? old.clientId : old.clientId || (linkedWork && linkedWork.clientId)));
      const source = type === 'work' ? linkedClient : linkedWork || linkedClient;
      if (source) ['island', 'address', 'latitude', 'longitude'].forEach(name => {
        const input = $('[name="' + name + '"]', $('#entity-form'));
        if (input && sameLinkedValue(name, old[name], source[name])) input.dataset.inherited = 'true';
      });
    }
    if (hasDetailedLines) updateQuoteTotals($('#entity-form'));
    if (type === 'quote') {
      const quoteForm = $('#entity-form');
      const catalogGroup = $('[data-catalog-group]', quoteForm);
      const catalogSearch = $('[data-catalog-search]', quoteForm);
      if (catalogGroup) catalogGroup.value = 'todas';
      if (catalogSearch) catalogSearch.value = '';
      renderQuoteCatalog(quoteForm);
      wireQuoteDraft(quoteForm, old);
    }
    const first = $('#entity-form input, #entity-form select, #entity-form textarea');
    if (first) first.focus({ preventScroll: true });
  }

  function readForm(form) {
    const out = {};
    new FormData(form).forEach((v, k) => { out[k] = String(v).trim(); });
    ['value', 'amount', 'taxRate', 'progress', 'probability', 'latitude', 'longitude'].forEach(k => { if (k in out) out[k] = out[k] === '' ? '' : num(out[k]); });
    if (out.progress != null) out.progress = Math.min(100, Math.max(0, out.progress));
    if (out.paid) out.paid = out.paid === 'Pagado';
    if (out.active) out.active = out.active === 'Activo';
    if (out.owner === '') out.owner = '';
    return out;
  }
  function sameLocationValue(field, left, right) {
    if (['latitude', 'longitude'].includes(field)) {
      const leftBlank = left == null || left === '';
      const rightBlank = right == null || right === '';
      if (leftBlank || rightBlank) return leftBlank === rightBlank;
      return Number(String(left).replace(',', '.')) === Number(String(right).replace(',', '.'));
    }
    return String(left == null ? '' : left).trim() === String(right == null ? '' : right).trim();
  }
  function sameLinkedValue(field, left, right) {
    const leftBlank = left == null || left === '';
    const rightBlank = right == null || right === '';
    if (leftBlank || rightBlank) return leftBlank === rightBlank;
    if (['budget', 'value', 'amount', 'taxRate', 'progress', 'probability'].includes(field)) {
      const leftNumber = parsedNumber(left);
      const rightNumber = parsedNumber(right);
      return leftNumber != null && rightNumber != null && leftNumber === rightNumber;
    }
    if ((Array.isArray(left) || Array.isArray(right) || (typeof left === 'object' && typeof right === 'object')) && left && right) {
      try { return JSON.stringify(left) === JSON.stringify(right); } catch (_) { return false; }
    }
    return sameLocationValue(field, left, right);
  }
  function syncLinkedFields(target, previousValues, nextValues, time, force) {
    if (!target || !nextValues) return false;
    let changed = false;
    Object.keys(nextValues).forEach(field => {
      const nextValue = nextValues[field] == null ? '' : nextValues[field];
      const previousValue = previousValues && previousValues[field] != null ? previousValues[field] : '';
      const currentValue = target[field] == null ? '' : target[field];
      if (force) {
        if (nextValue === '') return;
      } else if (currentValue !== '' && !sameLinkedValue(field, currentValue, previousValue)) return;
      if (sameLinkedValue(field, currentValue, nextValue)) return;
      target[field] = Array.isArray(nextValue) || (nextValue && typeof nextValue === 'object') ? clone(nextValue) : nextValue;
      changed = true;
    });
    if (changed) target.updatedAt = time;
    return changed;
  }
  function syncChangedFields(target, previousValues, nextValues, time) {
    if (!target || !nextValues) return false;
    let changed = false;
    Object.keys(nextValues).forEach(field => {
      const previousValue = previousValues && previousValues[field] != null ? previousValues[field] : '';
      const nextValue = nextValues[field] == null ? '' : nextValues[field];
      const currentValue = target[field] == null ? '' : target[field];
      if (sameLinkedValue(field, previousValue, nextValue) || sameLinkedValue(field, currentValue, nextValue)) return;
      target[field] = Array.isArray(nextValue) || (nextValue && typeof nextValue === 'object') ? clone(nextValue) : nextValue;
      changed = true;
    });
    if (changed) target.updatedAt = time;
    return changed;
  }
  function locationValues(record) {
    const item = record || {};
    return { island: item.island || '', address: item.address || '', latitude: item.latitude == null ? '' : item.latitude, longitude: item.longitude == null ? '' : item.longitude };
  }
  function sharedContactValues(record) {
    const item = record || {};
    const keys = ['name', 'company', 'phone', 'email', 'taxId', 'notes', ...CONTACT_FIELDS.map(([key]) => key)];
    return Object.fromEntries(keys.map(key => [key, item[key] ?? '']));
  }
  function locationChanged(previous, next) {
    const before = locationValues(previous);
    const after = locationValues(next);
    return Object.keys(after).some(field => !sameLocationValue(field, before[field], after[field]));
  }
  function syncSharedLocation(target, previous, next, time) {
    if (!locationChanged(previous, next)) return false;
    return syncChangedFields(target, locationValues(target), locationValues(next), time);
  }
  function clientForLead(lead) {
    return data.clients.find(item => item.id === lead.clientId) ||
      data.clients.find(item => item.sourceLeadId === lead.id) || null;
  }
  function leadsForClient(client) {
    return data.leads.filter(lead => clientForLead(lead)?.id === client.id);
  }
  function worksForClient(client) {
    const leads = leadsForClient(client);
    return data.works.filter(work => work.clientId === client.id || (!work.clientId &&
      leads.some(lead => work.id === lead.workId || work.sourceLeadId === lead.id)));
  }
  function syncLocationFromWork(work, previous, time) {
    if (work.separateAddress || (previous && previous.clientId !== work.clientId)) return false;
    const client = data.clients.find(item => item.id === work.clientId);
    if (!client) return false;
    const before = previous && !previous.separateAddress ? previous : client;
    const previousClient = clone(client);
    if (!locationChanged(before, work)) return false;
    const updatedClient = syncSharedLocation(client, before, work, time);
    return syncClientRelatedData(client, previousClient, time, { sourceWorkId: work.id, previousLocation: before }) || updatedClient;
  }
  function syncGeneratedValue(record, field, replacements, time) {
    if (!record) return false;
    const current = String(record[field] == null ? '' : record[field]);
    const replacement = (replacements || []).find(pair => pair[0] && pair[0] !== pair[1] && current === pair[0]);
    if (!replacement) return false;
    record[field] = replacement[1];
    record.updatedAt = time;
    return true;
  }
  function syncDraftInvoiceTitle(quoteId, previousTitle, nextTitle, time) {
    if (!quoteId || !previousTitle || previousTitle === nextTitle) return false;
    let changed = false;
    data.invoices.filter(item => item.sourceQuoteId === quoteId && item.status === 'Borrador' && item.title === previousTitle).forEach(invoice => {
      invoice.title = nextTitle;
      invoice.updatedAt = time;
      changed = true;
    });
    return changed;
  }
  function syncWorkGeneratedTitles(work, previousName, time) {
    if (!work || !previousName || previousName === work.name) return false;
    let changed = false;
    const rules = [
      ['tasks', 'Trabajo · '], ['quotes', 'Presupuesto · '], ['events', 'Visita de obra · '],
      ['documents', 'Documento · '], ['expenses', 'Gasto de obra · ']
    ];
    rules.forEach(([collection, prefix]) => {
      data[collection].filter(item => item.workId === work.id && (collection !== 'quotes' || item.status === 'Borrador')).forEach(item => {
        const oldTitle = item.title;
        if (syncGeneratedValue(item, 'title', [[prefix + previousName, prefix + work.name]], time)) {
          changed = true;
          if (collection === 'quotes') changed = syncDraftInvoiceTitle(item.id, oldTitle, item.title, time) || changed;
        }
      });
    });
    return changed;
  }
  function syncClientGeneratedTitles(client, previous, time) {
    if (!client || !previous) return false;
    const oldLabel = previous.company || previous.name || '';
    const nextLabel = client.company || client.name || '';
    let changed = false;
    const rules = [['tasks', 'Tarea · '], ['quotes', 'Presupuesto · '], ['events', 'Cita · ']];
    rules.forEach(([collection, prefix]) => {
      data[collection].filter(item => item.clientId === client.id && !item.workId && (collection !== 'quotes' || item.status === 'Borrador')).forEach(item => {
        const oldTitle = item.title;
        if (syncGeneratedValue(item, 'title', [[prefix + oldLabel, prefix + nextLabel]], time)) {
          changed = true;
          if (collection === 'quotes') changed = syncDraftInvoiceTitle(item.id, oldTitle, item.title, time) || changed;
        }
      });
    });
    return changed;
  }
  function syncClientDefaultWorkName(work, previousClient, client, time) {
    const oldLabel = previousClient.company || previousClient.name || '';
    const nextLabel = client.company || client.name || '';
    return syncGeneratedValue(work, 'name', [
      ['Obra · ' + oldLabel, 'Obra · ' + nextLabel],
      ['Nueva obra · ' + (previousClient.name || ''), 'Nueva obra · ' + (client.name || '')]
    ], time);
  }
  function syncLeadDefaultWorkName(work, previousLead, lead, time) {
    const oldLabel = previousLead.company || previousLead.name || '';
    const nextLabel = lead.company || lead.name || '';
    return syncGeneratedValue(work, 'name', [
      ['Obra · ' + oldLabel, 'Obra · ' + nextLabel],
      ['Nueva obra · ' + (previousLead.name || ''), 'Nueva obra · ' + (lead.name || '')]
    ], time);
  }
  function syncWorkRelatedData(work, previous, time) {
    if (!work || !previous) return false;
    let changed = false;
    if (work.name !== previous.name) changed = syncWorkGeneratedTitles(work, previous.name || '', time) || changed;
    data.events.filter(item => item.workId === work.id).forEach(event => {
      changed = syncLinkedFields(event, locationValues(previous), locationValues(work), time, false) || changed;
    });
    const oldClientId = previous.clientId || '';
    const nextClientId = work.clientId || '';
    if (oldClientId !== nextClientId) {
      const previousClient = data.clients.find(item => item.id === oldClientId);
      const nextClient = data.clients.find(item => item.id === nextClientId);
      if (previousClient && nextClient) {
        const previousName = work.name;
        changed = syncClientDefaultWorkName(work, previousClient, nextClient, time) || changed;
        if (work.name !== previousName) changed = syncWorkGeneratedTitles(work, previousName, time) || changed;
      }
      ['tasks', 'events', 'documents', 'expenses', 'quotes', 'invoices'].forEach(collection => {
        data[collection].filter(item => item.workId === work.id).forEach(item => {
          if (['quotes', 'invoices'].includes(collection) && item.status !== 'Borrador') return;
          const itemClientId = item.clientId || '';
          if (itemClientId !== '' && itemClientId !== oldClientId) return;
          if (itemClientId === nextClientId) return;
          item.clientId = nextClientId;
          item.updatedAt = time;
          changed = true;
        });
      });
    }
    return changed;
  }
  function syncLeadRelatedData(lead, previous, time) {
    const client = clientForLead(lead);
    let changed = false;
    if (client) {
      const previousClient = clone(client);
      const before = sharedContactValues(previous);
      const after = sharedContactValues(lead);
      before.company ||= before.name;
      after.company ||= after.name;
      changed = syncChangedFields(client, before, after, time);
      changed = syncSharedLocation(client, previous, lead, time) || changed;
      changed = syncClientRelatedData(client, previousClient, time, { sourceLeadId: lead.id, previousLocation: previous }) || changed;
    }
    const works = client ? worksForClient(client) : data.works.filter(work => !work.clientId &&
      (work.id === lead.workId || work.sourceLeadId === lead.id));
    works.forEach(work => {
      const previousWork = clone(work);
      if (!client && !work.separateAddress) changed = syncSharedLocation(work, previous, lead, time) || changed;
      if (!work.budgetSourceQuoteId && !sameLinkedValue('budget', previous.value, lead.value)) {
        changed = syncLinkedFields(work, { budget: num(previous.value) }, { budget: num(lead.value) }, time, false) || changed;
      }
      changed = syncLeadDefaultWorkName(work, previous, lead, time) || changed;
      changed = syncWorkRelatedData(work, previousWork, time) || changed;
    });
    return changed;
  }
  function syncClientRelatedData(client, previous, time, { sourceWorkId, sourceLeadId, previousLocation = previous } = {}) {
    let changed = false;
    leadsForClient(client).filter(lead => lead.id !== sourceLeadId).forEach(lead => {
      changed = syncChangedFields(lead, sharedContactValues(previous), sharedContactValues(client), time) || changed;
      changed = syncSharedLocation(lead, previousLocation, client, time) || changed;
    });
    const previousClientLocation = locationValues(previous);
    const nextLocation = locationValues(client);
    worksForClient(client).filter(work => work.id !== sourceWorkId).forEach(work => {
      const previousWork = clone(work);
      if (!work.separateAddress) changed = syncSharedLocation(work, previousLocation, client, time) || changed;
      changed = syncClientDefaultWorkName(work, previous, client, time) || changed;
      changed = syncWorkRelatedData(work, previousWork, time) || changed;
    });
    data.events.filter(event => event.clientId === client.id && !event.workId).forEach(event => {
      changed = syncLinkedFields(event, previousClientLocation, nextLocation, time, false) || changed;
    });
    changed = syncClientGeneratedTitles(client, previous, time) || changed;
    return changed;
  }
  function syncQuoteRelatedData(quote, previous, time) {
    if (!quote || !previous) return false;
    let changed = false;
    const sharedFields = ['title', 'clientId', 'workId', 'amount', 'taxRate', 'taxName', 'items'];
    const previousValues = {};
    const nextValues = {};
    sharedFields.forEach(field => { previousValues[field] = previous[field]; nextValues[field] = quote[field]; });
    data.invoices.filter(invoice => invoice.sourceQuoteId === quote.id && invoice.status === 'Borrador').forEach(invoice => {
      changed = syncLinkedFields(invoice, previousValues, nextValues, time, false) || changed;
    });
    if (quote.status === 'Aceptada' && quote.workId) {
      const work = data.works.find(item => item.id === quote.workId);
      if (work) {
        const previousAmount = previous.amount == null ? '' : previous.amount;
        const budgetFollowsQuote = work.budgetSourceQuoteId === quote.id || work.budget == null || work.budget === '' || sameLinkedValue('budget', work.budget, previousAmount);
        if (budgetFollowsQuote) {
          const nextBudget = num(quote.amount);
          if (!sameLinkedValue('budget', work.budget, nextBudget) || work.budgetSourceQuoteId !== quote.id) {
            work.budget = nextBudget;
            work.budgetSourceQuoteId = quote.id;
            work.updatedAt = time;
            changed = true;
          }
        }
      }
    }
    return changed;
  }
  function attachmentForm(item) {
    return '<section class="document-upload"><label class="field" for="document-file">Archivo de la factura o documento</label>' +
      '<input id="document-file" type="file" accept="image/*,application/pdf,.pdf"><label class="btn btn-sm document-camera">Hacer foto<input id="document-camera" type="file" accept="image/*" capture="environment"></label>' +
      '<p class="hint">' + (item.attachment ? 'Archivo actual: ' + esc(item.attachment.name) + '. Adjunta otro para reemplazarlo.' : 'Elige una foto o un PDF. Tamaño máximo del PDF: 2 MB.') + '</p>' +
      '<input type="hidden" name="invoiceId" value="' + esc(item.invoiceId || '') + '">' +
      '<details' + (item.url ? ' open' : '') + '><summary>Usar un enlace (opcional)</summary><label class="field">Enlace <input type="url" name="url" value="' + esc(item.url || '') + '"></label></details></section>';
  }

  function documentLink(value) {
    try { return ['http:', 'https:'].includes(new URL(value).protocol) ? new URL(value).href : ''; }
    catch (_) { return ''; }
  }

  function documentAction(item) {
    if (item.attachment) return '<button type="button" class="btn btn-sm" data-action="download-attachment" data-id="' + esc(item.id) + '">Descargar archivo</button>';
    const link = documentLink(item.url);
    return link ? '<a class="document-link btn btn-sm" href="' + esc(link) + '" target="_blank" rel="noopener">Abrir enlace ↗</a>' : '';
  }

  function attachmentImageUrl(attachment) {
    return /^[a-zA-Z0-9+/]+={0,2}$/.test(attachment.content || '') ? 'data:' + attachment.type + ';base64,' + attachment.content : '';
  }

  const DOCUMENT_BUCKET = 'gestion-clientes-documentos';

  async function attachmentContent(attachment) {
    if (attachment.content) return attachment.content;
    if (!attachment.path || !supa || !cloudUser || !canUseCloudData(cloudUser)
      || !attachment.path.startsWith(cloudUser.id + '/')) throw new Error('El adjunto necesita la conexión de su cuenta original.');
    const user = cloudUser;
    const result = await supa.storage.from(DOCUMENT_BUCKET).download(attachment.path);
    if (cloudUser !== user) throw new Error(accountMismatch);
    if (result.error) throw result.error;
    return toBase64Utf8(new Uint8Array(await result.data.arrayBuffer()));
  }

  async function prepareCloudAttachments(payload, user) {
    for (const document of payload.documents) {
      const file = document.attachment;
      if (!file?.content || cloudUser !== user) continue;
      if (!file.path && crypto.subtle) {
        try {
          const bytes = Uint8Array.from(atob(file.content), character => character.charCodeAt(0));
          const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
          const hash = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
          const kind = file.type.split('/').pop();
          const path = user.id + '/' + hash + '.' + kind;
          if (cloudUser !== user) return;
          const result = await supa.storage.from(DOCUMENT_BUCKET).upload(path, bytes, { contentType: file.type, upsert: true });
          if (result.error) throw result.error;
          const current = data.documents.find(row => row.id === document.id)?.attachment;
          if (current?.content === file.content && current.type === file.type) current.path = path;
          file.path = path;
        } catch (error) {
          console.warn('Se conserva el adjunto en la copia de datos.', error);
        }
      }
      if (file.path?.startsWith(user.id + '/')) delete file.content;
    }
  }

  async function portableBackupData() {
    const snapshot = clone(data);
    for (const document of snapshot.documents) {
      if (!document.attachment) continue;
      try {
        document.attachment.content = await attachmentContent(document.attachment);
        delete document.attachment.path;
      } catch (_) {
        throw new Error('Abre la nube de tu cuenta para incluir el adjunto «' + document.attachment.name + '» en la copia.');
      }
    }
    return snapshot;
  }

  async function downloadAttachment(attachment) {
    try {
      if (!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(attachment.type)) throw new Error('Formato no compatible');
      const name = String(attachment.name).replace(/[\\/:*?"<>|\u0000-\u001F]/g, '_');
      const bytes = Uint8Array.from(atob(await attachmentContent(attachment)), char => char.charCodeAt(0));
      if (!(await download(name, bytes, attachment.type))) toast('No se guardó el archivo.', 'bad');
    } catch (_) { toast('No se pudo abrir el archivo adjunto.', 'bad'); }
  }

  async function saveDocumentForm(form) {
    const submit = $('[type="submit"]', form);
    if (submit.disabled) return;
    const previous = data.documents.find(item => item.id === form.dataset.id);
    const file = $('#document-camera', form).files[0] || $('#document-file', form).files[0];
    const url = $('[name="url"]', form).value.trim();
    let attachment = previous?.attachment;
    submit.disabled = true;
    try {
      if (file) {
        const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
        const pdf = String.fromCharCode(...header.slice(0, 5)) === '%PDF-';
        if (pdf) {
          if (file.size > 2 * 1024 * 1024) throw new Error('El PDF supera los 2 MB. Reduce el tamaño del archivo e inténtalo de nuevo.');
          attachment = { type: 'application/pdf', name: file.name.replace(/(?:\.pdf)?$/i, '.pdf'), content: toBase64Utf8(new Uint8Array(await file.arrayBuffer())) };
        } else {
          const image = await window.GestionDelivery.compress(file, { maxDimension: 2000, maxLength: 700000 });
          attachment = { type: 'image/jpeg', name: (file.name.replace(/\.[^.]+$/, '') || 'documento') + '.jpg', content: image.split(',')[1] };
        }
      }
      if (!attachment && !documentLink(url)) throw new Error('Adjunta una fotografía o un PDF, o indica un enlace válido.');
      if (form.isConnected) saveEntity(form, { attachment, url });
    } catch (error) {
      toast(error.message || 'No se pudo guardar el archivo adjunto.', 'bad');
    } finally { submit.disabled = false; }
  }

  let undoSharedEdit = [];
  function revertSharedEdit() {
    const changes = undoSharedEdit;
    if (!changes.length) return;
    if (changes.some(({ key, before, hash }) => {
      const current = data[key].find(record => record.id === before.id);
      return !current || CORE.fingerprint(current) !== hash;
    })) return toast('Alguno de los registros volvió a cambiar. Ya no se puede deshacer esta edición conjunta.', 'bad');
    if (!confirm('¿Volver a los valores anteriores en los registros vinculados?')) return;
    const time = nowIso();
    if (!commitChange(() => changes.forEach(({ key, before }) => {
      const index = data[key].findIndex(record => record.id === before.id);
      data[key][index] = { ...before, updatedAt: time };
    }))) return;
    undoSharedEdit = [];
    $('#modal-root').innerHTML = '';
    render();
    toast('Cambios vinculados deshechos.', 'good');
  }

  function saveEntity(form, documentValues) {
    const type = form.dataset.type;
    const collection = TYPE_COLLECTION[type];
    const values = Object.assign(readForm(form), documentValues);
    if (!collection) return;
    if (type === 'payment') {
      const invoice = data.invoices.find(x => x.id === values.invoiceId);
      const existingPayment = form.dataset.id ? data.payments.find(payment => payment.id === form.dataset.id) : null;
      const previousAmountOnInvoice = existingPayment && existingPayment.invoiceId === values.invoiceId ? num(existingPayment.amount) : 0;
      if (!invoice || invoice.status === 'Borrador' || values.amount <= 0 || values.amount > outstanding(invoice) + previousAmountOnInvoice + 0.005) {
        toast('Indica un cobro mayor que cero y no superior al saldo pendiente.', 'bad');
        return;
      }
    }
    if (['quote', 'invoice'].includes(type) && $('[data-quote-line-list]', form)) {
      const detailed = quoteItemsFromForm(form);
      if (detailed.error) { toast(detailed.error, 'bad'); return; }
      values.items = detailed.items;
      values.amount = quoteBase(detailed.items);
    }
    if (['quote', 'invoice'].includes(type) && !form.dataset.id) values.taxName = data.company.taxName || 'IGIC';
    if (type === 'invoice' && values.status === 'Pagada') values.status = 'Emitida';
    if (type === 'lead' && values.probability === 0) values.probability = defaultProbability(values.stage);
    if (['task', 'quote', 'invoice', 'event', 'document'].includes(type) && values.workId) {
      const linkedWork = data.works.find(item => item.id === values.workId);
      if (linkedWork) values.clientId = linkedWork.clientId || '';
    }
    const id = form.dataset.id;
    const savedId = id || uid();
    const time = nowIso();
    const index = id ? data[collection].findIndex(x => x.id === id) : -1;
    if (id && index < 0) { toast('No se encontró el registro. Actualiza la lista e inténtalo de nuevo.', 'bad'); return; }
    const previousRecord = id ? clone(data[collection][index]) : null;
    if (['lead', 'client'].includes(type)) {
      if (Boolean(values.contactFrom) !== Boolean(values.contactUntil) || (values.contactFrom && values.contactFrom === values.contactUntil)) {
        toast('Indica dos horas distintas para el horario de contacto o deja ambas vacías.', 'bad');
        return;
      }
      const phone = phoneDigits(values.phone);
      if (phone.length >= 9 && phone !== phoneDigits(previousRecord?.phone)) {
        const linkedClient = previousRecord && (type === 'client' ? previousRecord : clientForLead(previousRecord));
        const linkedIds = new Set([id, linkedClient?.id, ...(linkedClient ? leadsForClient(linkedClient).map(lead => lead.id) : [])]);
        const duplicates = [...data.leads, ...data.clients].filter(row => !linkedIds.has(row.id) && phoneDigits(row.phone) === phone);
        if (duplicates.length && !confirm('El teléfono ya figura en ' + duplicates.map(row => row.company || row.name).join(', ') + '. ¿Guardar de todos modos?')) return;
      }
    }
    if (type === 'work') {
      values.separateAddress = form.elements.namedItem('separateAddress').checked;
      if (previousRecord?.delivery?.act) { values.status = 'Entregada'; values.progress = 100; }
      else if (values.status === 'Entregada') {
        toast('Abre Entrega y conformidad en la ficha de la obra para registrar la entrega.', 'bad');
        return;
      }
    }
    const confirmedPoint = form.dataset.confirmedAddress === values.address && form.dataset.confirmedIsland === (values.island || '');
    if (previousRecord && !confirmedPoint && ['lead', 'client', 'work', 'event'].includes(type)
      && (!sameLocationValue('address', previousRecord.address, values.address) || !sameLocationValue('island', previousRecord.island, values.island))) {
      ['latitude', 'longitude'].forEach(field => {
        if (sameLocationValue(field, previousRecord[field], values[field])) values[field] = '';
      });
    }
    if (type === 'work' && (!previousRecord || previousRecord.clientId !== values.clientId)) {
      const client = data.clients.find(item => item.id === values.clientId);
      values.sourceLeadId = client?.sourceLeadId || '';
      if (previousRecord && !values.separateAddress) Object.assign(values, locationValues(client));
      if (!previousRecord && client && !values.address && !siteCoordinates(values) && !values.separateAddress) {
        Object.assign(values, locationValues(client));
      }
    }
    const sharedCollections = ['lead', 'client', 'work'].includes(type) ? ['leads', 'clients', 'works', 'tasks', 'events', 'quotes', 'invoices', 'documents', 'expenses'] : [];
    const beforeSharedEdit = sharedCollections.length ? Object.fromEntries(sharedCollections.map(key => [key, clone(data[key])])) : null;
    let linkedDataUpdated = false;
    if (!commitChange(() => {
      if (id) {
        data[collection][index] = Object.assign({}, data[collection][index], values, { updatedAt: time });
        if (type === 'lead') linkedDataUpdated = syncLeadRelatedData(data.leads[index], previousRecord, time) || linkedDataUpdated;
        if (type === 'client') linkedDataUpdated = syncClientRelatedData(data.clients[index], previousRecord, time) || linkedDataUpdated;
        if (type === 'work') {
          if (!sameLinkedValue('budget', previousRecord.budget, data.works[index].budget)) data.works[index].budgetSourceQuoteId = '';
          linkedDataUpdated = syncWorkRelatedData(data.works[index], previousRecord, time) || linkedDataUpdated;
          linkedDataUpdated = syncLocationFromWork(data.works[index], previousRecord, time) || linkedDataUpdated;
        }
        if (type === 'quote') {
          const current = data.quotes[index];
          const previous = quoteSnapshot(previousRecord);
          if (JSON.stringify(previous) !== JSON.stringify(quoteSnapshot(current))) {
            current.revisions = [{ at: time, snapshot: previous }, ...(Array.isArray(previousRecord.revisions) ? previousRecord.revisions : [])].slice(0, 20);
          }
          linkedDataUpdated = syncQuoteRelatedData(current, previousRecord, time) || linkedDataUpdated;
        }
      }
      else {
        const created = Object.assign({ id: savedId, createdAt: time, updatedAt: time }, values);
        data[collection].unshift(created);
        if (type === 'work') linkedDataUpdated = syncLocationFromWork(created, null, time);
      }
    })) return;
    $('#modal-root').innerHTML = '';
    if (type === 'quote') {
      try { localStorage.removeItem(quoteDraftKey(form)); } catch (_) { /* Optional draft storage. */ }
    }
    const destination = { lead: 'leads', client: 'clients', work: 'works', task: 'tasks', quote: 'quotes', invoice: 'finance', expense: 'finance', event: 'agenda', document: 'documents', team: 'settings', payment: 'finance' }[type] || view;
    if (type === 'team') settingsTab = 'equipo';
    setView(form.dataset.returnToWork ? 'works' : destination);
    renderDetail(form.dataset.returnToWork ? 'work' : type, form.dataset.returnToWork || savedId);
    if (linkedDataUpdated && beforeSharedEdit) {
      undoSharedEdit = sharedCollections.flatMap(key => beforeSharedEdit[key].flatMap(before => {
        const after = data[key].find(record => record.id === before.id);
        return after?.updatedAt === time && CORE.fingerprint(before) !== CORE.fingerprint(after) ? [{ key, before, hash: CORE.fingerprint(after) }] : [];
      }));
      if (undoSharedEdit.length) renderDetail(form.dataset.returnToWork ? 'work' : type, form.dataset.returnToWork || savedId);
    }
    toast((id ? 'Cambios guardados' : 'Registro creado') + ' correctamente.' + (linkedDataUpdated ? ' Los datos relacionados también se actualizaron.' : ''), 'good');
  }

  function removeEntity(type, id) {
    const collection = TYPE_COLLECTION[type];
    if (!collection || !confirm('¿Eliminar este ' + TYPE_LABEL[type] + '? Esta acción no se puede deshacer.')) return;
    const record = data[collection].find(x => x.id === id);
    if (!record) return;
    if (!commitChange(() => {
      data[collection] = data[collection].filter(x => x.id !== id);
      data._meta.deleted[collection] = data._meta.deleted[collection] || {};
      data._meta.deleted[collection][id] = Date.now();
      if (type === 'invoice') {
        const invoicePayments = data.payments.filter(p => p.invoiceId === id);
        data._meta.deleted.payments = data._meta.deleted.payments || {};
        invoicePayments.forEach(p => { data._meta.deleted.payments[p.id] = Date.now(); });
        data.payments = data.payments.filter(p => p.invoiceId !== id);
      }
    })) return;
    $('#modal-root').innerHTML = '';
    render();
    toast('Registro eliminado.', 'good');
  }

  function convertLead(id, createWork) {
    const lead = data.leads.find(x => x.id === id);
    if (!lead) return;
    if (lead.clientId) { setView('clients'); renderDetail('client', lead.clientId); return; }
    const time = nowIso();
    const client = { id: uid(), name: lead.name || '', company: lead.company || lead.name || '', phone: lead.phone || '', email: lead.email || '', island: lead.island || '', address: lead.address || '', latitude: lead.latitude == null ? '' : lead.latitude, longitude: lead.longitude == null ? '' : lead.longitude, notes: lead.notes || '', createdAt: time, updatedAt: time, sourceLeadId: lead.id };
    for (const key of ['taxId', ...CONTACT_FIELDS.map(([field]) => field)]) if (lead[key]) client[key] = lead[key];
    const work = createWork ? { id: uid(), name: lead.company ? 'Obra · ' + lead.company : 'Nueva obra · ' + lead.name, clientId: client.id, island: lead.island || '', address: lead.address || '', latitude: lead.latitude == null ? '' : lead.latitude, longitude: lead.longitude == null ? '' : lead.longitude, status: 'Pendiente', budget: num(lead.value), progress: 0, notes: 'Creada desde el lead. Completa dirección, fechas y alcance.', createdAt: time, updatedAt: time, sourceLeadId: lead.id } : null;
    if (!commitChange(() => {
      data.clients.unshift(client);
      if (work) data.works.unshift(work);
      const currentLead = data.leads.find(x => x.id === id);
      currentLead.stage = 'Ganado';
      currentLead.clientId = client.id;
      currentLead.workId = work ? work.id : '';
      currentLead.updatedAt = time;
    })) return;
    $('#modal-root').innerHTML = '';
    setView(work ? 'works' : 'clients');
    renderDetail(work ? 'work' : 'client', work ? work.id : client.id);
    toast(work ? 'Cliente y primera obra creados. Ya puedes organizar tareas y presupuestos.' : 'Lead convertido en cliente. Ya puedes crear su primera obra desde esta ficha.', 'good');
  }

  function updateLeadStage(id, stage) {
    const lead = data.leads.find(x => x.id === id);
    if (!lead || !STATUS.lead.includes(stage)) return;
    if (commitChange(() => { lead.stage = stage; lead.updatedAt = nowIso(); })) {
      renderDetail('lead', id);
      toast('Oportunidad actualizada: ' + stage + '.', 'good');
    }
  }

  function moveRecord(type, id, status) {
    const record = type === 'lead' ? data.leads.find(item => item.id === id) : type === 'work' ? data.works.find(item => item.id === id) : type === 'task' ? data.tasks.find(item => item.id === id) : null;
    const allowed = STATUS[type];
    if (!record || !allowed || !allowed.includes(status)) return;
    if (type === 'work' && (status === 'Entregada' || record.delivery?.act)) {
      toast('El estado de entrega se gestiona desde Entrega y conformidad.', 'bad');
      return;
    }
    const field = type === 'lead' ? 'stage' : 'status';
    if (record[field] === status) return;
    if (commitChange(() => {
      record[field] = status;
      if (type === 'lead' && status === 'Ganado' && !record.probability) record.probability = 100;
      if (type === 'work' && status === 'Terminada') record.progress = 100;
      record.updatedAt = nowIso();
    })) {
      render();
      toast((type === 'lead' ? 'Lead' : type === 'task' ? 'Tarea' : 'Obra') + ' movido a «' + status + '».', 'good');
    }
  }

  function applyWorkflowAction(target) {
    const { type, id, step } = target.dataset;
    const collection = TYPE_COLLECTION[type];
    const record = collection && data[collection].find(item => item.id === id);
    if (!record || step !== nextWorkflowAction(type, record)) return;
    if (type === 'quote' && record.status === 'Borrador' && !confirmQuoteReview(record)) return;
    if (type === 'invoice') {
      openForm('invoice', id, { status: 'Emitida', date: today });
      return;
    }
    const keepDetail = Boolean(target.closest('#modal-root'));
    const time = nowIso();
    if (!commitChange(() => {
      if (type === 'event') {
        record.status = isEventOpen(record) ? 'Realizada' : 'Pendiente';
        record.completedAt = record.status === 'Realizada' ? time : '';
      }
      if (type === 'work') {
        record.status = record.status === 'En curso' ? 'Terminada' : 'En curso';
        if (record.status === 'Terminada') record.progress = 100;
      }
      if (type === 'lead') {
        record.nextDate = '';
        record.lastFollowupAt = time;
        if (record.stage === 'Nuevo') {
          record.stage = 'Contactado';
          if (!record.probability || +record.probability === defaultProbability('Nuevo')) record.probability = defaultProbability('Contactado');
        }
      }
      if (type === 'quote') {
        const previous = clone(record);
        record.status = record.status === 'Borrador' ? 'Enviada' : 'Aceptada';
        syncQuoteRelatedData(record, previous, time);
      }
      record.updatedAt = time;
    })) return;
    render();
    if (keepDetail) renderDetail(type, id);
    toast(type === 'lead' ? 'Seguimiento marcado como hecho.' : 'Estado actualizado: ' + record.status + '.', 'good');
  }

  function advanceLead(id) {
    const lead = data.leads.find(x => x.id === id);
    if (!lead) return;
    const stages = ['Nuevo', 'Contactado', 'Cualificado', 'Propuesta enviada'];
    const index = stages.indexOf(lead.stage);
    if (index < 0 || index >= stages.length - 1) { openConvertLead(id); return; }
    updateLeadStage(id, stages[index + 1]);
  }

  function openQuickNew(target) {
    const type = target.dataset.type;
    const preset = {};
    if (target.dataset.clientId) preset.clientId = target.dataset.clientId;
    if (target.dataset.workId) preset.workId = target.dataset.workId;
    const lead = target.dataset.leadId ? data.leads.find(x => x.id === target.dataset.leadId) : null;
    if (lead && type === 'event') {
      preset.title = 'Seguimiento · ' + (lead.company || lead.name || 'oportunidad');
      preset.date = lead.nextDate || today;
      preset.kind = 'Llamada';
      preset.island = lead.island || '';
      preset.notes = 'Seguimiento comercial de ' + (lead.company || lead.name || 'la oportunidad') + (lead.phone ? ' · Teléfono: ' + lead.phone : '');
    }
    const client = preset.clientId ? data.clients.find(x => x.id === preset.clientId) : null;
    const work = preset.workId ? data.works.find(x => x.id === preset.workId) : null;
    if (type === 'work' && client) {
      preset.island = preset.island || client.island || '';
      preset.address = preset.address || client.address || '';
      preset.latitude = preset.latitude == null ? client.latitude == null ? '' : client.latitude : preset.latitude;
      preset.longitude = preset.longitude == null ? client.longitude == null ? '' : client.longitude : preset.longitude;
    }
    if (type === 'event') {
      const source = work || client;
      if (work && !preset.clientId && work.clientId) preset.clientId = work.clientId;
      preset.island = preset.island || (source && source.island) || '';
      preset.address = preset.address || (source && source.address) || '';
      preset.latitude = preset.latitude == null ? source && source.latitude != null ? source.latitude : '' : preset.latitude;
      preset.longitude = preset.longitude == null ? source && source.longitude != null ? source.longitude : '' : preset.longitude;
    }
    if (type === 'work' && client) preset.name = 'Obra · ' + (client.company || client.name);
    if (type === 'quote') preset.title = 'Presupuesto · ' + (work ? work.name : client ? (client.company || client.name) : '');
    if (type === 'task') preset.title = (work ? 'Trabajo · ' + work.name : client ? 'Tarea · ' + (client.company || client.name) : '');
    if (type === 'event' && !preset.title && (work || client)) preset.title = (work ? 'Visita de obra · ' + work.name : 'Cita · ' + (client.company || client.name));
    if (type === 'document' && work) preset.title = 'Documento · ' + work.name;
    if (type === 'expense' && work) preset.title = 'Gasto de obra · ' + work.name;
    openForm(type, '', preset);
  }

  function inheritSiteFields(form, changedName) {
    const type = form.dataset.type;
    if (!['work', 'task', 'quote', 'invoice', 'event', 'document'].includes(type)) return;
    const clientSelect = $('[name="clientId"]', form);
    const workSelect = $('[name="workId"]', form);
    let relatedWork = workSelect && workSelect.value ? data.works.find(item => item.id === workSelect.value) : null;
    if (changedName === 'clientId' && relatedWork && relatedWork.clientId !== (clientSelect && clientSelect.value)) {
      workSelect.value = '';
      workSelect.dataset.inherited = 'true';
      relatedWork = null;
    }
    if (changedName === 'workId' && relatedWork && clientSelect) {
      clientSelect.value = relatedWork.clientId || '';
      clientSelect.dataset.inherited = 'true';
    }
    const relatedClientId = relatedWork && relatedWork.clientId || (clientSelect && clientSelect.value) || '';
    const relatedClient = data.clients.find(item => item.id === relatedClientId);
    const source = relatedWork || relatedClient;
    if (!source) return;
    const resetSharedAddress = type === 'work' && form.dataset.id && changedName === 'clientId' &&
      !form.elements.namedItem('separateAddress').checked;
    ['island', 'address', 'latitude', 'longitude'].forEach(name => {
      const input = $('[name="' + name + '"]', form);
      if (!input || (!resetSharedAddress && input.value && input.dataset.inherited !== 'true')) return;
      const value = source[name];
      input.value = value == null ? '' : String(value);
      input.dataset.inherited = 'true';
    });
  }

  function quoteToInvoice(id) {
    const q = data.quotes.find(x => x.id === id);
    if (!q) return;
    const existingInvoice = data.invoices.find(invoice => invoice.sourceQuoteId === q.id);
    if (existingInvoice) {
      renderDetail('invoice', existingInvoice.id);
      toast('Este presupuesto ya tiene una factura vinculada. He abierto la existente.', 'good');
      return;
    }
    const previousQuote = clone(q);
    const time = nowIso();
    const invoice = { id: uid(), title: q.title, number: '', clientId: q.clientId, workId: q.workId, date: today, due: '', amount: num(q.amount), items: Array.isArray(q.items) ? clone(q.items) : [], taxName: q.taxName || data.company.taxName || 'IGIC', taxRate: num(q.taxRate), status: 'Borrador', notes: '', createdAt: time, updatedAt: time, sourceQuoteId: q.id };
    if (!commitChange(() => {
      data.invoices.unshift(invoice);
      const currentQuote = data.quotes.find(x => x.id === id);
      currentQuote.status = 'Aceptada';
      currentQuote.updatedAt = time;
      syncQuoteRelatedData(currentQuote, previousQuote, time);
    })) return;
    $('#modal-root').innerHTML = '';
    setView('finance');
    toast('Presupuesto convertido en factura borrador.', 'good');
  }

  function openPayment(invoiceId) {
    const invoice = data.invoices.find(x => x.id === invoiceId);
    if (!invoice) return;
    if (invoice.status === 'Borrador') return toast('Emite la factura antes de registrar un cobro.', 'bad');
    if (outstanding(invoice) <= 0) return toast('Esta factura ya está completamente cobrada.', 'good');
    openForm('payment', '', { invoiceId, amount: outstanding(invoice), date: today });
  }

  function mergeData(local, remote) {
    const result = normalize(local);
    COLLECTIONS.forEach(c => {
      const map = new Map();
      (local[c] || []).concat(remote[c] || []).forEach(item => {
        const old = map.get(item.id);
        if (!old || String(item.updatedAt || item.createdAt || '') > String(old.updatedAt || old.createdAt || '')) map.set(item.id, item);
      });
      const deletes = Object.assign({}, (local._meta && local._meta.deleted && local._meta.deleted[c]) || {}, (remote._meta && remote._meta.deleted && remote._meta.deleted[c]) || {});
      result[c] = Array.from(map.values()).filter(item => Number(deletes[item.id] || 0) < new Date(item.updatedAt || item.createdAt || 0).getTime());
      result._meta.deleted[c] = deletes;
    });
    const resolvedConflicts = Object.assign({}, (local._meta && local._meta.resolvedConflicts) || {}, (remote._meta && remote._meta.resolvedConflicts) || {});
    const conflictMap = new Map();
    ((local._meta && local._meta.syncConflicts) || []).concat((remote._meta && remote._meta.syncConflicts) || []).forEach(conflict => {
      if (!conflict || !conflict.id || resolvedConflicts[conflict.id]) return;
      conflictMap.set(conflict.id, conflict);
    });
    result._meta.syncConflicts = Array.from(conflictMap.values());
    result._meta.resolvedConflicts = resolvedConflicts;
    const localUpdated = Number(local._meta && local._meta.companyUpdated || 0);
    const remoteUpdated = Number(remote._meta && remote._meta.companyUpdated || 0);
    result.company = remoteUpdated > localUpdated ? remote.company : local.company;
    result._meta.companyUpdated = Math.max(localUpdated, remoteUpdated);
    return result;
  }

  async function initCloud() {
    const cfg = window.GESTION_CLIENTES_SUPABASE_CONFIG || {};
    if (!window.supabase || !cfg.url || !cfg.publishableKey) {
      cloudProblem = 'La conexión de nube no está configurada en esta instalación.';
      updateCloudPill('error');
      return;
    }
    try {
      supa = window.supabase.createClient(cfg.url, cfg.publishableKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'gestion_clientes_auth_v1' } });
      const { data: result } = await supa.auth.getSession();
      cloudUser = result && result.session ? result.session.user : null;
      if (cloudUser) syncCloud(false);
      updateCloudPill();
    } catch (err) { console.warn('No se pudo iniciar la sincronización.', err); cloudProblem = cloudErrorMessage(err); updateCloudPill('error'); }
  }
  function cloudErrorMessage(error) {
    const code = String(error && error.code || '').toLowerCase();
    const message = String(error && error.message || error || '').toLowerCase();
    if (code === 'pgrst205' || code === '42p01' || /could not find the table|relation .* does not exist/.test(message)) {
      return 'Supabase no encuentra public.gestion_clientes. Descarga el SQL de esta app y ejecútalo una vez en el Editor SQL del proyecto; no modifica los datos de Control Laboral.';
    }
    if (/email_not_confirmed|email not confirmed|email confirmation/.test(code + ' ' + message)) {
      return 'Confirma el correo que Supabase envió al crear la cuenta. Después inicia sesión con esos mismos datos.';
    }
    if (/invalid_credentials|invalid login credentials|invalid email or password/.test(code + ' ' + message)) {
      return 'El correo o la contraseña no coinciden. Comprueba que usas la cuenta creada en el móvil y su contraseña de 6 caracteres.';
    }
    if (/weak_password|password.*(too short|at least|minimum)/.test(code + ' ' + message)) {
      return 'Supabase rechazó la contraseña al crear la cuenta. Usa la contraseña de la cuenta existente para iniciar sesión.';
    }
    if (/failed to fetch|network|fetcherror|timeout/.test(code + ' ' + message)) {
      return 'No se pudo conectar con Supabase. Comprueba internet e inténtalo de nuevo.';
    }
    if (/permission denied|row-level security|rls|42501/.test(code + ' ' + message)) {
      return 'Supabase bloqueó el acceso a la tabla. Ejecuta el SQL de configuración para aplicar los permisos privados.';
    }
    return 'No se pudo conectar. ' + String(error && error.message || 'Comprueba el correo, la conexión y la configuración de Supabase.');
  }
  function updateCloudPill(state) {
    const pill = $('#sync-pill');
    if (!pill) return;
    pill.dataset.state = state || (cloudUser ? 'ok' : 'local');
    $('#sync-label').textContent = state === 'busy' ? 'Sincronizando…' : state === 'error' ? 'Error de sincronización' : cloudUser ? 'Nube conectada' : 'Guardado en este dispositivo';
  }
  let cloudRowCache;
  async function readCloudRow(userId) {
    if (cloudRowCache?.userId === userId && cloudRowCache.row?.updated_at) {
      const probe = await supa.from(CLOUD_TABLE).select('updated_at').eq('user_id', userId).maybeSingle();
      if (probe.error) throw probe.error;
      if (!probe.data) { cloudRowCache = undefined; return { data: null }; }
      if (probe.data.updated_at === cloudRowCache.row.updated_at) return { data: cloudRowCache.row };
    }
    const result = await supa.from(CLOUD_TABLE).select('payload,updated_at').eq('user_id', userId).maybeSingle();
    if (result.error) throw result.error;
    cloudRowCache = { userId, row: result.data };
    return result;
  }

  async function syncCloud(force) {
    if (!supa || !cloudUser || !navigator.onLine) return;
    if (cloudBusy) {
      cloudSyncPending = true;
      cloudSyncPendingForce = cloudSyncPendingForce || !!force;
      return;
    }
    cloudBusy = true; updateCloudPill('busy');
    const previousData = JSON.stringify(data);
    const previousConflictCount = (data._meta.syncConflicts || []).length;
    try {
      const user = cloudUser;
      if (!canUseCloudData(user)) throw new Error(accountMismatch);
      const result = await readCloudRow(user.id);
      if (cloudUser !== user) return;
      let remote = result.data && result.data.payload ? normalize(result.data.payload) : null;
      const shouldReplaceRemote = replaceCloudOnNextSync || localStorage.getItem(KEY + '_replace_cloud_pending') === '1';
      if (remote && !shouldReplaceRemote) {
        let snapshot = null;
        try { snapshot = JSON.parse(localStorage.getItem(KEY + '_sync_base') || 'null'); } catch (_) {}
        const conflicts = snapshot ? CORE.findSyncConflicts(snapshot, data, remote) : CORE.findUnbasedConflicts(data, remote);
        conflicts.forEach(conflict => {
          const same = (data._meta.syncConflicts || []).some(row => row.collection === conflict.collection && row.recordId === conflict.recordId && row.localHash === conflict.localHash && row.remoteHash === conflict.remoteHash);
          if (same) return;
          data._meta.syncConflicts.push(Object.assign({ id: uid(), detectedAt: nowIso() }, conflict));
        });
        data = mergeData(data, remote);
      }
      const payload = clone(data);
      await prepareCloudAttachments(payload, user);
      if (cloudUser !== user) return;
      const previousRemoteTime = result.data && Date.parse(result.data.updated_at);
      const remoteUpdatedAt = new Date(Math.max(Date.now(), Number.isFinite(previousRemoteTime) ? previousRemoteTime + 1 : 0)).toISOString();
      let saveResult;
      if (result.data && !shouldReplaceRemote && CORE.stableStringify(payload) === CORE.stableStringify(result.data.payload)) {
        // The cloud copy already matches the merged local state.
      } else if (result.data) {
        saveResult = await supa.from(CLOUD_TABLE).update({ payload, updated_at: remoteUpdatedAt })
          .eq('user_id', user.id).eq('updated_at', result.data.updated_at).select('updated_at').maybeSingle();
        if (saveResult.error) throw saveResult.error;
        if (!saveResult.data) {
          const raceError = new Error('La nube cambió durante la sincronización; se volverá a comparar antes de guardar.');
          raceError.code = 'GC_SYNC_RACE';
          throw raceError;
        }
      } else {
        saveResult = await supa.from(CLOUD_TABLE).insert({ user_id: user.id, payload, updated_at: remoteUpdatedAt }).select('updated_at').maybeSingle();
        if (saveResult.error) {
          if (String(saveResult.error.code || '') === '23505') {
            const raceError = new Error('La nube se creó durante la sincronización; se volverá a comparar antes de guardar.');
            raceError.code = 'GC_SYNC_RACE';
            throw raceError;
          }
          throw saveResult.error;
        }
        if (!saveResult.data) throw new Error('Supabase no confirmó la escritura de datos.');
      }
      if (cloudUser !== user) return;
      if (saveResult?.data) cloudRowCache = { userId: user.id, row: { payload, updated_at: saveResult.data.updated_at } };
      cloudProblem = '';
      cloudSetupRequired = false;
      cloudRaceRetryCount = 0;
      if (shouldReplaceRemote) {
        replaceCloudOnNextSync = false;
        try { localStorage.removeItem(KEY + '_replace_cloud_pending'); } catch (_) {}
      }
      try {
        localStorage.setItem(KEY, JSON.stringify(data));
        localStorage.setItem(KEY + '_cloud_at', nowIso());
        localStorage.setItem(KEY + '_sync_base', JSON.stringify(CORE.makeSyncSnapshot(payload)));
      } catch (storageError) { console.warn('No se pudo guardar el estado de sincronización local.', storageError); }
      mirrorBridgeStorage();
      queueReminderRefresh();
      updateCloudPill('ok');
      const currentConflictCount = (data._meta.syncConflicts || []).length;
      const addedConflicts = currentConflictCount - previousConflictCount;
      if (addedConflicts > 0) toast('Detecté cambios distintos en ' + addedConflicts + ' registro(s). Revisa Ajustes → Datos y nube para elegir qué versión conservar.', 'bad');
      else if (force) toast('Sincronización completada.', 'good');
      if (JSON.stringify(data) !== previousData) {
        if ($('#modal-root').children.length) cloudRefreshPending = true;
        else render();
      }
    } catch (err) {
      console.error('Error de sincronización:', err);
      const code = String(err && err.code || '').toLowerCase();
      const syncRace = code === 'gc_sync_race';
      if (syncRace && cloudRaceRetryCount < 3) {
        cloudRaceRetryCount++;
        cloudSyncPending = true;
        cloudSyncPendingForce = cloudSyncPendingForce || !!force;
        cloudProblem = 'La nube cambió a la vez que este dispositivo. Estoy comparando ambas versiones antes de guardar.';
        updateCloudPill('busy');
      } else {
        cloudRaceRetryCount = 0;
        cloudProblem = syncRace ? 'La nube siguió cambiando durante varios intentos. Tus datos locales siguen guardados; pulsa Sincronizar ahora para volver a intentarlo.' : cloudErrorMessage(err);
        cloudSetupRequired = code === 'pgrst205' || code === '42p01' || /could not find the table|relation .* does not exist/i.test(String(err && err.message || ''));
        updateCloudPill('error');
        if (force) toast(cloudProblem, 'bad');
      }
      if (view === 'settings') {
        if ($('#modal-root').children.length) cloudRefreshPending = true;
        else render();
      }
    } finally {
      cloudBusy = false;
      if (cloudSyncPending && supa && cloudUser && navigator.onLine) {
        const pendingForce = cloudSyncPendingForce;
        cloudSyncPending = false;
        cloudSyncPendingForce = false;
        setTimeout(() => syncCloud(pendingForce), 250);
      }
    }
  }

  function syncConflictCaption(item) {
    if (!item) return 'Registro eliminado en este dispositivo';
    return [item.name || item.company || item.title || item.number || item.description || 'Registro', item.stage || item.status || '', item.updatedAt ? dateFmt(String(item.updatedAt).slice(0, 10)) : ''].filter(Boolean).join(' · ');
  }

  function resolveSyncConflict(conflictId, versionName) {
    const conflict = (data._meta.syncConflicts || []).find(row => row.id === conflictId);
    if (!conflict || !COLLECTIONS.includes(conflict.collection)) return;
    const chosen = conflict[versionName === 'remote' ? 'remoteVersion' : 'localVersion'];
    if (!confirm('Se conservará esta versión de «' + syncConflictCaption(chosen) + '» y se sincronizará en tus dispositivos. ¿Confirmas?')) return;
    const collection = conflict.collection;
    const recordId = String(conflict.recordId);
    const competingTimes = [conflict.localVersion, conflict.remoteVersion].map(row => row && new Date(row.updatedAt || row.createdAt || 0).getTime()).filter(Number.isFinite);
    const resolutionTime = Math.max(Date.now(), ...competingTimes) + 1000;
    if (!data._meta.deleted[collection]) data._meta.deleted[collection] = {};
    if (chosen) {
      const saved = Object.assign({}, clone(chosen), { id: recordId, updatedAt: new Date(resolutionTime).toISOString() });
      const index = data[collection].findIndex(row => String(row.id) === recordId);
      if (index >= 0) data[collection][index] = saved;
      else data[collection].push(saved);
      delete data._meta.deleted[collection][recordId];
    } else {
      data[collection] = data[collection].filter(row => String(row.id) !== recordId);
      data._meta.deleted[collection][recordId] = resolutionTime;
    }
    data._meta.resolvedConflicts[conflict.id] = new Date(resolutionTime).toISOString();
    data._meta.syncConflicts = data._meta.syncConflicts.filter(row => row.id !== conflict.id);
    if (save()) { render(); toast('Conflicto resuelto. La versión elegida se sincronizará.', 'good'); }
  }

  async function cloudLogin(form, mode) {
    if (!supa) { cloudProblem = 'No está disponible el cliente de nube. Recarga la app y comprueba la conexión.'; render(); return toast(cloudProblem, 'bad'); }
    try {
      const fd = new FormData(form);
      const email = String(fd.get('email') || '').trim();
      const password = String(fd.get('password') || '');
      const passwordInput = form.elements.namedItem('password');
      if (passwordInput) passwordInput.value = '';
      cloudEmailDraft = email;
      const result = mode === 'signup'
        ? await supa.auth.signUp({ email, password })
        : await supa.auth.signInWithPassword({ email, password });
      if (result.error) {
        cloudProblem = cloudErrorMessage(result.error);
        render();
        return toast(cloudProblem, 'bad');
      }
      if (!result.data.session && mode === 'signup') {
        cloudUser = null;
        cloudProblem = 'Cuenta creada. Confirma el correo que Supabase envió antes de iniciar sesión.';
        updateCloudPill();
        render();
        return toast(cloudProblem, 'good');
      }
      if (!result.data.session) {
        cloudUser = null;
        cloudProblem = 'Supabase no devolvió una sesión. Confirma el correo de la cuenta y vuelve a intentarlo.';
        render();
        return toast(cloudProblem, 'bad');
      }
      cloudProblem = '';
      cloudUser = result.data && result.data.user ? result.data.user : null;
      updateCloudPill();
      await syncCloud(true);
      render();
    } catch (err) { cloudProblem = cloudErrorMessage(err); render(); toast(cloudProblem, 'bad'); }
  }
  async function cloudLogout() {
    if (supa) {
      const result = await supa.auth.signOut({ scope: 'local' });
      if (result.error) return toast(cloudErrorMessage(result.error), 'bad');
    }
    cloudUser = null; cloudProblem = ''; updateCloudPill(); render(); toast('Sesión cerrada. Tus datos locales siguen disponibles.');
  }

  function toBase64Utf8(content) {
    const bytes = content instanceof Uint8Array ? content : new TextEncoder().encode(String(content));
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode.apply(null, bytes.subarray(offset, offset + 0x8000));
    }
    return btoa(binary);
  }
  function download(name, content, type) {
    const run = () => downloadNow(name, content, type);
    const result = downloadQueue.then(run, run);
    downloadQueue = result.then(() => undefined, () => undefined);
    return result;
  }
  function downloadNow(name, content, type) {
    const mime = type || 'application/octet-stream';
    const encoded = toBase64Utf8(content);
    if (window.AndroidBridge && typeof window.AndroidBridge.saveFile === 'function') {
      const requestId = String(Date.now()) + String(++saveRequestSequence).padStart(5, '0');
      return new Promise(resolve => {
        pendingNativeSaves.set(requestId, resolve);
        try { window.AndroidBridge.saveFile(encoded, name, mime, requestId); }
        catch (_) { pendingNativeSaves.delete(requestId); resolve(false); }
      });
    }
    if (window.GestionClientesDesktopBridge && typeof window.GestionClientesDesktopBridge.saveFile === 'function') {
      return window.GestionClientesDesktopBridge.saveFile(name, mime, encoded).then(Boolean).catch(() => false);
    }
    const blob = new Blob([content], { type: type || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return Promise.resolve(true);
  }
  async function backup() {
    const snapshot = await portableBackupData().catch(error => { toast(error.message, 'bad'); return null; });
    if (!snapshot) return;
    const payload = { app: 'Gestión Clientes', exportedAt: nowIso(), data: snapshot };
    const saved = await download('gestion-clientes-copia-' + today + '.json', JSON.stringify(payload, null, 2), 'application/json');
    toast(saved ? 'Copia de seguridad guardada.' : 'No se guardó la copia de seguridad.', saved ? 'good' : 'bad');
  }
  async function restoreFile(file) {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const inspected = CORE.inspectBackup(parsed);
      if (!inspected.valid) throw new Error(inspected.error);
      const recordCount = Object.values(inspected.counts).reduce((sum, count) => sum + count, 0);
      const countSummary = Object.entries(inspected.counts).filter(([, count]) => count).map(([name, count]) => count + ' ' + name).join(', ') || 'ningún registro';
      if (cloudUser && !canUseCloudData(cloudUser)) return toast(accountMismatch, 'bad');
      const cloudText = cloudUser ? ' La nube conectada también se reemplazará con esta copia y se sincronizará en tus otros dispositivos.' : '';
      if (!confirm('La copia contiene ' + recordCount + ' registros (' + countSummary + '). Se sustituirán los datos locales.' + cloudText + '\n\nAntes descargaré una copia de seguridad del estado actual. ¿Continuar?')) return;
      const safety = { app: 'Gestión Clientes', exportedAt: nowIso(), reason: 'Antes de restaurar ' + (file.name || ''), data: await portableBackupData() };
      const safetySaved = await download('gestion-clientes-antes-de-restaurar-' + today + '.json', JSON.stringify(safety, null, 2), 'application/json');
      if (!safetySaved) return toast('No se sustituyeron los datos porque no se guardó la copia de seguridad previa.', 'bad');
      const previousData = data;
      const previousRecoveryState = storageRecoveryRequired;
      data = normalize(inspected.data);
      storageRecoveryRequired = false;
      replaceCloudOnNextSync = !!cloudUser;
      try {
        if (replaceCloudOnNextSync) localStorage.setItem(KEY + '_replace_cloud_pending', '1');
        else localStorage.removeItem(KEY + '_replace_cloud_pending');
      } catch (_) {}
      if (!save(false)) {
        data = previousData;
        storageRecoveryRequired = previousRecoveryState;
        replaceCloudOnNextSync = false;
        try { localStorage.removeItem(KEY + '_replace_cloud_pending'); } catch (_) {}
        return;
      }
      if (storageRecoveryRequired) return;
      if (cloudUser) syncCloud(true);
      render();
      toast('Copia restaurada. Se sustituyeron ' + recordCount + ' registros locales' + (cloudUser ? ' y se actualizará la copia de nube.' : '.'), 'good');
    } catch (error) {
      toast(error && error.message || 'El archivo no contiene una copia válida.', 'bad');
    } finally {
      const input = $('#restore-input');
      if (input) input.value = '';
    }
  }
  function csvEscape(v) { let s = String(v == null ? '' : v); if (/^[\s]*[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }
  function csvFor(collection) {
    const rows = data[collection] || [];
    if (!rows.length) return '\ufeffSin registros\n';
    const keys = Array.from(new Set(rows.flatMap(x => Object.keys(x).filter(k => !['id', 'createdAt', 'updatedAt'].includes(k)))));
    return '\ufeff' + [keys.map(csvEscape).join(';')].concat(rows.map(x => keys.map(k => {
      if (k === 'clientId') return csvEscape(selected(data.clients, x[k]));
      if (k === 'workId') return csvEscape(workName(x[k]));
      if (k === 'owner') return csvEscape(teamName(x[k]));
      if (k === 'attachment') return csvEscape(x[k]?.name || '');
      if (k === 'activityLog') return csvEscape(JSON.stringify(x[k] || []));
      if (x[k] && typeof x[k] === 'object') return csvEscape(JSON.stringify(x[k]));
      return csvEscape(x[k]);
    }).join(';'))).join('\r\n');
  }
  async function exportAll() {
    const collections = COLLECTIONS.filter(collection => data[collection].length);
    if (!collections.length) return toast('No hay registros para exportar.', 'bad');
    for (let index = 0; index < collections.length; index++) {
      const collection = collections[index];
      const saved = await download('gestion-clientes-' + collection + '-' + today + '.csv', csvFor(collection), 'text/csv;charset=utf-8');
      if (!saved) return toast('Exportación detenida en ' + collection + '. Se guardaron ' + index + ' de ' + collections.length + ' archivos.', 'bad');
    }
    toast('Exportación completa: ' + collections.length + ' archivos CSV guardados.', 'good');
  }
  async function exportReport() {
    const groups = [
      ['Leads', data.leads], ['Clientes', data.clients], ['Obras', data.works], ['Tareas', data.tasks], ['Presupuestos', data.quotes], ['Facturas', data.invoices], ['Cobros', data.payments], ['Gastos', data.expenses]
    ];
    let lines = ['Sección;Registro;Estado;Relacionado;Importe;Fecha'];
    groups.forEach(([name, rows]) => rows.forEach(x => lines.push([name, x.name || x.title || x.number || '', x.stage || x.status || '', selected(data.clients, x.clientId) || workName(x.workId) || '', x.amount == null ? '' : x.amount, x.date || x.due || x.createdAt || ''].map(csvEscape).join(';'))));
    const saved = await download('gestion-clientes-informe-' + today + '.csv', '\ufeff' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    toast(saved ? 'Informe CSV guardado.' : 'No se pudo guardar el informe CSV.', saved ? 'good' : 'bad');
  }
  function openCustomerDocument(type, id) {
    const invoice = type === 'invoice';
    const item = (invoice ? data.invoices : data.quotes).find(row => row.id === id);
    if (!item || (!invoice && !confirmQuoteReview(item))) return;
    const label = invoice ? (item.status === 'Borrador' ? 'Factura · Borrador' : 'Factura') : 'Presupuesto';
    const client = data.clients.find(row => row.id === item.clientId) || {};
    const brand = normalizeBranding(data.company.branding);
    const sourceQuote = invoice && data.quotes.find(row => row.id === item.sourceQuoteId);
    const copiedQuoteNotes = sourceQuote && (sourceQuote.notes === item.notes ||
      (sourceQuote.revisions || []).some(revision => revision.snapshot?.notes === item.notes));
    const notes = invoice ? (copiedQuoteNotes ? '' : item.notes) : item.clientTerms;
    const fields = [
      ['Emisor', data.company.name || brand.appName],
      ['NIF / CIF del emisor', data.company.taxId],
      ['Dirección del emisor', data.company.address],
      ['Contacto', [data.company.phone, data.company.email].filter(Boolean).join(' · ')],
      ['Cliente', [client.company, client.name].filter(Boolean).filter((value, i, all) => all.indexOf(value) === i).join(' · ')],
      ['NIF / CIF del cliente', client.taxId],
      ['Dirección del cliente', client.address],
      ['Fecha de emisión', dateFmt(item.date)],
      [invoice ? 'Vencimiento' : 'Válido hasta', (invoice ? item.due : item.validUntil) ? dateFmt(invoice ? item.due : item.validUntil) : '']
    ].filter(([, value]) => value);
    const lines = (Array.isArray(item.items) ? item.items : []).map(line => [
      CORE.customerMaterialDescription(line.customerDescription || line.description) || line.category || 'Partida',
      num(line.quantity).toLocaleString('es-ES') + ' ' + (line.unit || 'ud'),
      money(line.unitPrice), money(quoteLineTotal(line)), line.category || 'Otros'
    ]);
    const totals = [
      ['Base imponible', money(item.amount)],
      [(item.taxName || 'IGIC') + ' (' + num(item.taxRate) + ' %)', money(taxAmount(item))],
      ['Total', money(total(item))]
    ];
    const study = !invoice && data.works.find(work => work.id === item.workId)?.solarStudy;
    const result = study?.result;
    const solar = result ? [
      ['Producción anual estimada', solarNumber(result.annualKwh) + ' kWh'],
      ['Rendimiento', solarNumber(result.specificYield) + ' kWh/kWp'],
      ['Potencia', solarNumber(study.config?.peakPower || result.config?.peakPower) + ' kWp'],
      ['Radiación anual', solarNumber(result.annualIrradiation) + ' kWh/m²'],
      ...(result.monthly || []).map(row => [monthName(row.month), solarNumber(row.energyKwh) + ' kWh']),
      ['Fuente', 'PVGIS 5.3 (Comisión Europea, JRC). La producción real depende de la instalación y las sombras.']
    ] : [];
    const title = [label, item.number].filter(Boolean).join(' ');
    const model = { title, subject: item.title, logo: brand.logoData, fields, lines, totals, solar, notes, notesLabel: invoice ? 'Detalle' : 'Condiciones' };
    const fieldMarkup = rows => rows.map(([key, value]) => '<div><dt>' + esc(key) + '</dt><dd>' + esc(value) + '</dd></div>').join('');
    const lineMarkup = lines.length ? '<h3>Desglose de partidas</h3><table class="customer-document-lines"><thead><tr><th>Concepto</th><th>Cantidad</th><th>Precio unit.</th><th>Importe</th></tr></thead><tbody>' + lines.map(([description, quantity, unitPrice, amount, category]) =>
      '<tr><td><small>' + esc(category) + '</small><strong>' + esc(description) + '</strong></td><td>' + esc(quantity) + '</td><td>' + esc(unitPrice) + '</td><td>' + esc(amount) + '</td></tr>').join('') + '</tbody></table>' : '';
    $('#modal-root').innerHTML = '<div class="modal-backdrop" data-action="backdrop"><section class="modal customer-document-modal" role="dialog" aria-modal="true" aria-labelledby="customer-document-title"><div class="modal-head"><h2 id="customer-document-title">Vista de cliente</h2><button class="close-btn" type="button" data-action="close-modal" aria-label="Cerrar">×</button></div><div class="modal-body"><article class="customer-document">' +
      '<header class="customer-document-header"><div>' + (model.logo ? '<img alt="" src="' + esc(model.logo) + '">' : '') + '<h3>' + esc(title) + '</h3><p>' + esc(model.subject) + '</p></div><div class="customer-document-total"><span>Total con impuestos</span><strong>' + esc(totals.at(-1)[1]) + '</strong></div></header>' +
      '<div class="customer-document-details"><section><h3>Emisor</h3><dl>' + fieldMarkup(fields.filter(([key]) => ['Emisor', 'NIF / CIF del emisor', 'Dirección del emisor', 'Contacto'].includes(key))) + '</dl></section>' +
      '<section><h3>Cliente y fechas</h3><dl>' + fieldMarkup(fields.filter(([key]) => !['Emisor', 'NIF / CIF del emisor', 'Dirección del emisor', 'Contacto'].includes(key))) + '</dl></section></div>' +
      lineMarkup + '<section class="customer-document-summary"><h3>Resumen de importes</h3><dl class="customer-document-totals">' + fieldMarkup(totals) + '</dl></section>' + (notes ? '<h3>' + model.notesLabel + '</h3><p>' + esc(notes) + '</p>' : '') +
      (solar.length ? '<h3>Estimación solar</h3><dl>' + fieldMarkup(solar) + '</dl>' : '') +
      '</article><p class="modal-note" role="status"></p></div><div class="modal-foot"><div><button type="button" class="btn btn-sm" data-action="detail" data-type="' + type + '" data-id="' + esc(id) + '">Volver a la ficha</button>' +
      (invoice ? '' : '<button type="button" class="btn btn-sm" data-action="share-quote" data-id="' + esc(id) + '">Enlace seguro</button>') +
      '</div><div><button type="button" class="btn btn-sm" data-document-pdf="download">Descargar PDF</button><button type="button" class="btn btn-primary btn-sm" data-document-pdf="share">Compartir PDF</button></div></div></section></div>';
    const modal = $('.customer-document-modal');
    const status = $('[role="status"]', modal);
    const fileName = (label.toLowerCase() + '-' + (item.number || item.title || 'cliente')).replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 100) + '.pdf';
    const buttons = $$('[data-document-pdf]', modal);
    let pdf;
    buttons.forEach(button => button.addEventListener('click', async () => {
      buttons.forEach(control => { control.disabled = true; });
      status.textContent = 'Preparando PDF…';
      try {
        pdf ||= await window.GestionDelivery.generateCustomerPdf(model);
        if (!modal.isConnected) return;
        const share = button.dataset.documentPdf === 'share';
        if (share && window.AndroidBridge?.sharePdf?.(toBase64Utf8(pdf), fileName)) {
          status.textContent = 'PDF listo para compartir.';
          return;
        }
        if (share && typeof navigator.share === 'function') {
          const files = [new File([pdf], fileName, { type: 'application/pdf' })];
          if (navigator.canShare?.({ files })) {
            try {
              await navigator.share({ files });
              status.textContent = 'PDF entregado al menú de compartir.';
              return;
            } catch (error) {
              if (error.name === 'AbortError') { status.textContent = 'Puedes volver a compartir el PDF.'; return; }
            }
          }
        }
        const saved = await download(fileName, pdf, 'application/pdf');
        status.textContent = saved ? 'PDF guardado. Puedes adjuntarlo en WhatsApp o correo.' : 'El PDF no se guardó. Puedes intentarlo de nuevo.';
      } catch (error) {
        console.error('PDF de cliente:', error);
        status.textContent = 'No se pudo preparar el PDF. Vuelve a intentarlo.';
      } finally {
        buttons.forEach(control => { control.disabled = false; });
      }
    }));
  }

  function printPage() {
    if (window.AndroidBridge && typeof window.AndroidBridge.printReport === 'function') window.AndroidBridge.printReport();
    else window.print();
  }

  function handleAction(target) {
    const action = target.dataset.action;
    if (action === 'brand-palette') {
      const form = target.closest('#branding-form');
      const palette = BRAND_PALETTES.find(item => item.id === target.dataset.palette);
      if (!form || !palette) return;
      $('[name="palette"]', form).value = palette.id;
      $('[name="primaryColor"]', form).value = palette.primary;
      $('[name="secondaryColor"]', form).value = palette.secondary;
      updateBrandingPreview();
      return;
    }
    if (action === 'brand-remove-logo') {
      brandLogoDraft = '';
      const input = $('#brand-logo-file'); if (input) input.value = '';
      updateBrandingPreview();
      return;
    }
    if (action === 'brand-reset') { render(); toast('Cambios de marca descartados.', 'good'); return; }
    if (action === 'brand-download-icon') { const form = $('#branding-form'); if (form) downloadBrandIcon(readBrandingDraft(form)); return; }
    if (action === 'close-sidebar') { $('#sidebar').classList.remove('open'); return; }
    if (action === 'close-modal') { $('#modal-root').innerHTML = ''; if (cloudRefreshPending) render(); return; }
    if (action === 'show-all-quote-catalog') {
      const form = target.closest('form');
      const group = $('[data-catalog-group]', form);
      const search = $('[data-catalog-search]', form);
      if (group) group.value = 'todas';
      if (search) search.value = '';
      renderQuoteCatalog(form);
      return;
    }
    if (action === 'coelca-import-file') { const input = $('#coelca-cost-file'); if (input) input.click(); return; }
    if (action === 'coelca-cost-template') { downloadCoelcaCostTemplate(); return; }
    if (action === 'coelca-clear-costs') {
      if (!confirm('¿Vaciar los costes Coelca importados? Las partidas y presupuestos guardados no se borrarán.')) return;
      if (commitChange(() => { data.company.coelcaCatalog = []; data._meta.companyUpdated = Date.now(); })) { render(); toast('Tarifa Coelca eliminada. Los costes ya guardados en presupuestos se conservan.', 'good'); }
      return;
    }
    if (action === 'quote-jump') {
      const section = document.getElementById(target.dataset.section);
      if (section && target.closest('form')?.contains(section)) {
        section.focus({ preventScroll: true });
        section.scrollIntoView({ block: 'start' });
      }
      return;
    }
    if (action === 'add-quote-line') { addQuoteLine(target.closest('form')); return; }
    if (action === 'add-catalog-quote-line') { addCatalogQuoteLine(target.closest('form'), target.dataset.catalogId); return; }
    if (action === 'add-solar-quote-bundle') { addSolarQuoteBundle(target.closest('form')); return; }
    if (action === 'save-quote-line-to-catalog') { saveQuoteLineToCatalog(target.closest('form'), target.closest('.quote-line-card')); return; }
    if (action === 'remove-saved-quote-catalog-item') { removeSavedQuoteCatalogItem(target.dataset.catalogId, target.closest('form')); return; }
    if (action === 'remove-quote-line') {
      const form = target.closest('form');
      const row = target.closest('.quote-line-card');
      const list = form && $('[data-quote-line-list]', form);
      if (row && list) {
        row.remove();
        if (!list.children.length) list.innerHTML = quoteLineMarkup({ category: 'Mano de obra', description: '', quantity: '', unit: 'horas', unitPrice: '' });
        updateQuoteTotals(form);
      }
      return;
    }
    if (action === 'backdrop' && target === $('.modal-backdrop')) { $('#modal-root').innerHTML = ''; if (cloudRefreshPending) render(); return; }
    if (action === 'new') { openForm(target.dataset.type, null, { category: target.dataset.category, kind: target.dataset.kind }); return; }
    if (action === 'quick-new') { openQuickNew(target); return; }
    if (action === 'local-assistant') { void openAssistant(target.dataset.type, target.dataset.id); return; }
    if (action === 'download-attachment') {
      const document = data.documents.find(item => item.id === target.dataset.id);
      if (document?.attachment) downloadAttachment(document.attachment);
      return;
    }
    if (action === 'invoice-attachment') {
      const invoice = data.invoices.find(item => item.id === target.dataset.id);
      if (invoice) openForm('document', null, { kind: 'Factura', title: invoice.number || '', invoiceId: invoice.id, clientId: invoice.clientId, workId: invoice.workId });
      return;
    }
    if (action === 'work-delivery') { openWorkDelivery(target.dataset.id); return; }
    if (action === 'edit') { openForm(target.dataset.type, target.dataset.id); return; }
    if (action === 'delete') { removeEntity(target.dataset.type, target.dataset.id); return; }
    if (action === 'detail') { closeGlobalSearch(true); renderDetail(target.dataset.type, target.dataset.id); $('#sidebar').classList.remove('open'); return; }
    if (action === 'lead-temperature') {
      const lead = data.leads.find(item => item.id === target.dataset.id);
      const temperature = target.dataset.temperature;
      if (lead && LEAD_TEMPERATURES.includes(temperature) && temperature !== lead.temperature &&
          commitChange(() => { lead.temperature = temperature; lead.updatedAt = nowIso(); })) {
        render();
        renderDetail('lead', lead.id);
      }
      return;
    }
    if (action === 'convert-lead') { openConvertLead(target.dataset.id); return; }
    if (action === 'convert-lead-finish') { convertLead(target.dataset.id, target.dataset.createWork === 'true'); return; }
    if (action === 'advance-lead') { advanceLead(target.dataset.id); return; }
    if (action === 'reopen-lead') { updateLeadStage(target.dataset.id, 'Nuevo'); return; }
    if (action === 'log-whatsapp-notice') { openActivityForm(target.dataset.type, target.dataset.id, '', target.dataset.message); return; }
    if (action === 'new-activity') { openActivityForm(target.dataset.type, target.dataset.id); return; }
    if (action === 'edit-activity') { openActivityForm('', '', target.dataset.id); return; }
    if (action === 'delete-activity') { deleteActivity(target.dataset.id); return; }
    if (action === 'edit-location') {
      openForm(target.dataset.type, target.dataset.id);
      $('#f-address')?.focus();
      return;
    }
    if (action === 'lookup-address' || action === 'use-current-location') {
      void pickFormLocation(target, action === 'use-current-location');
      return;
    }
    if (action === 'edit-work-contact') {
      openForm('client', target.dataset.id);
      $('#entity-form').dataset.returnToWork = target.dataset.workId;
      return;
    }
    if (action === 'solar-config') { openSolarConfig(target.dataset.id); return; }
    if (action === 'solar-download') { downloadSolarResult(target.dataset.id); return; }
    if (action === 'preview-customer-document') { openCustomerDocument(target.dataset.type, target.dataset.id); return; }
    if (action === 'share-quote') {
      const quote = data.quotes.find(item => item.id === target.dataset.id);
      if (quote) openQuoteShare(quote.id);
      return;
    }
    if (action === 'quote-restore-revision') {
      const quote = data.quotes.find(item => item.id === target.dataset.id);
      const revision = quote?.revisions?.[Number(target.dataset.index)];
      if (revision?.snapshot?.items) openForm('quote', quote.id, revision.snapshot);
      return;
    }
    if (action === 'create-quote-link') { createQuoteShare(); return; }
    if (action === 'revoke-quote-link') { revokeQuoteShare(target.dataset.quoteId, target.dataset.id); return; }
    if (action === 'copy-quote-link') { copyQuoteLink(); return; }
    if (action === 'quote-to-invoice') { quoteToInvoice(target.dataset.id); return; }
    if (action === 'export-quote-materials') { exportQuoteMaterials(target.dataset.id); return; }
    if (action === 'payment') { openPayment(target.dataset.id); return; }
    if (action === 'undo-shared-edit') { revertSharedEdit(); return; }
    if (action === 'advance-workflow') { applyWorkflowAction(target); return; }
    if (action === 'postpone-task') {
      const task = data.tasks.find(row => row.id === target.dataset.id);
      if (!task || !isTaskOpen(task)) return;
      const date = new Date([today, myDayDate || today, task.due || today].sort().at(-1) + 'T12:00:00');
      date.setDate(date.getDate() + 1);
      if (commitChange(() => { task.due = dateKey(date); task.updatedAt = nowIso(); })) {
        render();
        toast('Tarea aplazada al ' + dateFmt(task.due) + '.', 'good');
      }
      return;
    }
    if (action === 'toggle-task') {
      const t = data.tasks.find(x => x.id === target.dataset.id);
      const status = target.dataset.status;
      if (!t || !['Hecha', 'Pendiente'].includes(status) || isTaskOpen(t) === (status === 'Pendiente')) return;
      const inDetail = Boolean(target.closest('#modal-root'));
      if (commitChange(() => { t.status = status; t.updatedAt = nowIso(); t.completedAt = status === 'Hecha' ? t.updatedAt : ''; })) {
        render();
        if (inDetail) renderDetail('task', t.id);
        toast(status === 'Hecha' ? 'Tarea marcada como hecha.' : 'Tarea reabierta.', 'good');
      }
      return;
    }
    if (action === 'toggle-view-mode') { const key = target.dataset.listKey; if (key && viewModes[key]) { viewModes[key] = target.dataset.viewMode === 'board' ? 'board' : 'list'; render(); } return; }
    if (action === 'settings-tab') { settingsTab = target.dataset.tab || 'empresa'; if (view !== 'settings') { setView('settings'); return; } updateNavigationState(); render(); return; }
    if (action === 'contact-snooze') {
      const lead = data.leads.find(item => item.id === target.dataset.id);
      if (!lead) return;
      const date = new Date(today + 'T12:00:00');
      date.setDate(date.getDate() + 2);
      const nextDate = dateKey(date);
      if (commitChange(() => { lead.nextDate = nextDate; lead.updatedAt = nowIso(); })) {
        render();
        toast('Seguimiento movido al ' + dateFmt(nextDate) + '.', 'good');
      }
      return;
    }
    if (action === 'queue-step') {
      callQueueIndex += Number(target.dataset.delta);
      render();
      return;
    }
    if (action === 'queue-contact') {
      const type = target.dataset.type === 'client' ? 'client' : 'lead';
      const lead = (type === 'client' ? data.clients : data.leads).find(item => item.id === target.dataset.id);
      if (!lead) { event.preventDefault(); return; }
      const start = lead.contactFrom;
      const end = lead.contactUntil;
      const time = new Date().toTimeString().slice(0, 5);
      const outside = start && end && (start < end ? time < start || time >= end : time >= end && time < start);
      if (outside && !confirm('El horario preferido es de ' + start + ' a ' + end + '. ¿Contactar de todos modos?')) {
        event.preventDefault();
        return;
      }
      const channel = target.dataset.kind === 'WhatsApp' ? 'WhatsApp' : 'Llamada';
      const group = target.closest('[data-contact-group]');
      const message = channel === 'WhatsApp' && group ? ($('[data-contact-message]', group)?.value || '').trim() : '';
      if (channel === 'WhatsApp' && group) {
        const url = whatsappUrl(lead.phone, message);
        if (!url) { event.preventDefault(); return; }
        target.href = url;
      }
      openActivityForm(type, lead.id, null, message, channel);
      return;
    }
    if (action === 'myday-shift') { callQueueIndex = 0; const d = new Date((myDayDate || today) + 'T12:00:00'); d.setDate(d.getDate() + Number(target.dataset.delta || 0)); myDayDate = dateKey(d); render(); return; }
    if (action === 'toggle-reminders') { void toggleReminders(); return; }
    if (action === 'myday-today') { callQueueIndex = 0; myDayDate = today; render(); return; }
    if (action === 'month-shift') { const d = new Date(agendaMonth + '-01T12:00:00'); d.setMonth(d.getMonth() + Number(target.dataset.delta || 0)); agendaMonth = dateKey(d).slice(0, 7); render(); return; }
    if (action === 'month-today') { agendaMonth = today.slice(0, 7); render(); return; }
    if (action === 'resolve-sync-conflict') { resolveSyncConflict(target.dataset.id, target.dataset.version); return; }
    if (action === 'export-sync-conflicts') {
      const content = { app: 'Gestión Clientes', exportedAt: nowIso(), conflicts: data._meta.syncConflicts || [] };
      download('gestion-clientes-conflictos-' + today + '.json', JSON.stringify(content, null, 2), 'application/json').then(saved => toast(saved ? 'Versiones en conflicto guardadas.' : 'No se guardó el archivo de conflictos.', saved ? 'good' : 'bad'));
      return;
    }
    if (action === 'backup') { backup(); return; }
    if (action === 'restore') { $('#restore-input').click(); return; }
    if (action === 'export-all') { exportAll(); return; }
    if (action === 'export-report') { exportReport(); return; }
    if (action === 'cloud-setup') { download('gestion-clientes-supabase-setup.sql', CLOUD_SETUP_SQL, 'text/plain;charset=utf-8').then(saved => toast(saved ? 'SQL de Gestión Clientes guardado. Revísalo antes de ejecutarlo.' : 'No se guardó el archivo SQL.', saved ? 'good' : 'bad')); return; }
    if (action === 'toggle-theme') { toggleTheme(); return; }
    if (action === 'print') { printPage(); return; }
    if (action === 'cloud-sync') { syncCloud(true); return; }
    if (action === 'cloud-logout') { cloudLogout(); return; }
    const viewButton = target.closest('[data-view]');
    if (viewButton) setView(viewButton.dataset.view);
  }

  document.addEventListener('click', (event) => {
    if (Date.now() < suppressKanbanClickUntil && event.target.closest('.kanban-card')) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    if (event.target.closest('.document-link')) return;
    if (!event.target.closest('.global-search')) closeGlobalSearch(false);
    const nav = event.target.closest('[data-view]');
    if (nav) { event.preventDefault(); setView(nav.dataset.view); return; }
    const target = event.target.closest('[data-action]');
    if (target) {
      // A submit button has no data-action of its own, so its closest action
      // ancestor is the backdrop. Ignore clicks within the modal itself.
      if (target.dataset.action === 'backdrop' && event.target !== target) return;
      handleAction(target);
    }
  });
  document.addEventListener('dragstart', event => {
    const card = event.target.closest && event.target.closest('[data-drag-type][data-drag-id]');
    if (!card || !card.closest('.kanban-board')) return;
    activeDrag = { type: card.dataset.dragType, id: card.dataset.dragId };
    card.classList.add('is-dragging');
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', card.dataset.dragType + '|' + card.dataset.dragId);
    }
  });
  document.addEventListener('dragover', event => {
    const column = event.target.closest && event.target.closest('[data-drop-type][data-drop-status]');
    if (!column || !activeDrag || column.dataset.dropType !== activeDrag.type) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    column.classList.add('is-drop-target');
  });
  document.addEventListener('dragleave', event => {
    const column = event.target.closest && event.target.closest('[data-drop-type][data-drop-status]');
    if (column && (!event.relatedTarget || !column.contains(event.relatedTarget))) column.classList.remove('is-drop-target');
  });
  document.addEventListener('drop', event => {
    const column = event.target.closest && event.target.closest('[data-drop-type][data-drop-status]');
    if (!column) return;
    event.preventDefault();
    column.classList.remove('is-drop-target');
    const payload = event.dataTransfer && event.dataTransfer.getData('text/plain').split('|');
    const dropped = activeDrag || (payload && payload.length === 2 ? { type: payload[0], id: payload[1] } : null);
    activeDrag = null;
    if (dropped && dropped.type === column.dataset.dropType) moveRecord(dropped.type, dropped.id, column.dataset.dropStatus);
  });
  document.addEventListener('dragend', event => {
    const card = event.target.closest && event.target.closest('[data-drag-type][data-drag-id]');
    if (card) card.classList.remove('is-dragging');
    $$('.kanban-column.is-drop-target').forEach(column => column.classList.remove('is-drop-target'));
    activeDrag = null;
  });
  document.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    const handle = event.target.closest && event.target.closest('.kanban-drag-handle');
    const card = handle && handle.closest('.kanban-card[data-drag-type][data-drag-id]');
    if (!card) return;
    touchDrag = { card, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, type: card.dataset.dragType, id: card.dataset.dragId, started: false, column: null, ghost: null };
    if (handle.setPointerCapture) handle.setPointerCapture(event.pointerId);
  });
  document.addEventListener('pointermove', event => {
    if (!touchDrag || event.pointerId !== touchDrag.pointerId) return;
    const deltaX = event.clientX - touchDrag.startX;
    const deltaY = event.clientY - touchDrag.startY;
    if (!touchDrag.started && Math.hypot(deltaX, deltaY) < 9) return;
    if (!touchDrag.started) {
      touchDrag.started = true;
      touchDrag.card.classList.add('is-dragging');
      const title = $('.kanban-card-open strong', touchDrag.card);
      const ghost = document.createElement('div');
      ghost.className = 'kanban-drag-ghost';
      ghost.textContent = title ? title.textContent : 'Mover registro';
      document.body.appendChild(ghost);
      touchDrag.ghost = ghost;
    }
    if (event.cancelable) event.preventDefault();
    if (touchDrag.ghost) { touchDrag.ghost.style.left = (event.clientX + 14) + 'px'; touchDrag.ghost.style.top = (event.clientY + 14) + 'px'; }
    const element = document.elementFromPoint(event.clientX, event.clientY);
    const column = element && element.closest('[data-drop-type][data-drop-status]');
    if (touchDrag.column && touchDrag.column !== column) touchDrag.column.classList.remove('is-drop-target');
    touchDrag.column = column && column.dataset.dropType === touchDrag.type ? column : null;
    if (touchDrag.column) touchDrag.column.classList.add('is-drop-target');
  }, { passive: false });
  function finishTouchDrag(event, shouldMove) {
    if (!touchDrag || (event && event.pointerId !== touchDrag.pointerId)) return;
    const drag = touchDrag;
    if (shouldMove && drag.started && event) {
      const element = document.elementFromPoint(event.clientX, event.clientY);
      const finalColumn = element && element.closest('[data-drop-type][data-drop-status]');
      drag.column = finalColumn && finalColumn.dataset.dropType === drag.type ? finalColumn : null;
    }
    touchDrag = null;
    if (drag.card) drag.card.classList.remove('is-dragging');
    if (drag.column) drag.column.classList.remove('is-drop-target');
    if (drag.ghost) drag.ghost.remove();
    if (drag.started) {
      suppressKanbanClickUntil = Date.now() + 550;
      if (shouldMove && drag.column) moveRecord(drag.type, drag.id, drag.column.dataset.dropStatus);
    }
  }
  document.addEventListener('pointerup', event => finishTouchDrag(event, true));
  document.addEventListener('pointercancel', event => finishTouchDrag(event, false));
  document.addEventListener('submit', (event) => {
    if (event.target.id === 'inbox-create' || event.target.matches('.inbox-message-form')) { event.preventDefault(); saveInboxForm(event.target); }
    else if (event.target.id === 'entity-form') {
      event.preventDefault();
      if (event.target.dataset.type === 'document') saveDocumentForm(event.target);
      else saveEntity(event.target);
    }
    else if (event.target.id === 'activity-form') { event.preventDefault(); saveActivity(event.target); }
    else if (event.target.id === 'solar-config-form') { event.preventDefault(); saveSolarConfiguration(event.target).catch(error => toast(error && error.message || 'No se pudo guardar la configuración PVGIS.', 'bad')); }
    else if (event.target.id === 'branding-form') {
      event.preventDefault();
      const branding = readBrandingDraft(event.target);
      if (commitChange(() => {
        data.company.branding = branding;
        data._meta.companyUpdated = Date.now();
      })) { brandLogoDraft = branding.logoData; render(); toast('Identidad de marca guardada y sincronizada con tus datos.', 'good'); }
    }
    else if (event.target.id === 'company-form') {
      event.preventDefault();
      const companyValues = {};
      new FormData(event.target).forEach((v, k) => { companyValues[k] = String(v).trim(); });
      companyValues.taxName = 'IGIC';
      companyValues.taxRate = num(companyValues.taxRate);
      ['laborOfficialCost', 'laborHelperCost'].forEach(key => { companyValues[key] = companyValues[key] === '' ? '' : num(companyValues[key]); });
      if (commitChange(() => {
        Object.assign(data.company, companyValues);
        data._meta.companyUpdated = Date.now();
      })) { render(); toast('Datos de empresa guardados.', 'good'); }
    } else if (event.target.id === 'cloud-form') {
      event.preventDefault();
      const mode = event.submitter && event.submitter.dataset.cloudMode || 'login';
      cloudLogin(event.target, mode);
    }
  });
  document.addEventListener('input', (event) => {
    if (event.target.matches("[data-contact-message]")) {
      const link = $('[data-kind="WhatsApp"]', event.target.closest('[data-contact-group]'));
      if (link) {
        const url = new URL(link.href);
        const message = event.target.value.trim();
        if (message) url.searchParams.set('text', message);
        else url.searchParams.delete('text');
        link.href = url;
      }
      return;
    }
    if (event.target.form && event.target.form.id === 'branding-form') {
      if (['primaryColor', 'secondaryColor'].includes(event.target.name)) {
        const primary = $('[name="primaryColor"]', event.target.form).value.toUpperCase();
        const secondary = $('[name="secondaryColor"]', event.target.form).value.toUpperCase();
        const match = BRAND_PALETTES.find(item => item.primary === primary && item.secondary === secondary);
        $('[name="palette"]', event.target.form).value = match ? match.id : 'custom';
      }
      updateBrandingPreview();
    }
    if (event.target.matches('[data-catalog-search]')) renderQuoteCatalog(event.target.form);
    if (event.target.matches('[data-solar-bundle-power]')) event.target.dataset.userSet = 'true';
    if (event.target.id === 'global-search-input') renderGlobalSearch(event.target.value);
    if (event.target.id === 'search-input') {
      searchText = event.target.value;
      const caret = event.target.selectionStart;
      render();
      const input = $('#search-input');
      if (input) { input.focus(); input.setSelectionRange(caret, caret); }
    }
    if (event.target.matches('[data-quote-field="unit"]')) event.target.dataset.autoUnit = 'false';
    if (event.target.matches('[data-quote-field="unitCost"]')) {
      const row = event.target.closest('.quote-line-card');
      const source = row && $('[data-quote-field="unitCostSource"]', row);
      if (source) source.value = 'Coste manual editado en este presupuesto';
    }
    if (event.target.form && event.target.form.id === 'entity-form' && ['address', 'latitude', 'longitude'].includes(event.target.name)) {
      if (event.target.name === 'address' && event.target.form.dataset.confirmedAddress !== undefined &&
          event.target.value !== event.target.form.dataset.confirmedAddress) {
        delete event.target.form.dataset.confirmedAddress;
        ['latitude', 'longitude'].forEach(name => { event.target.form.elements.namedItem(name).value = ''; });
      }
      event.target.dataset.inherited = 'false';
      if (event.target.name === 'address') ['latitude', 'longitude'].forEach(name => {
        const coordinate = $('[name="' + name + '"]', event.target.form);
        if (coordinate && coordinate.dataset.inherited === 'true') {
          coordinate.value = '';
          coordinate.dataset.inherited = 'false';
        }
      });
    }
    if (event.target.form && event.target.form.id === 'entity-form' && $('[data-quote-line-list]', event.target.form)) updateQuoteTotals(event.target.form);
  });
  document.addEventListener('change', (event) => {
    if (event.target.id === 'reminder-time' && /^([01]\d|2[0-3]):[0-5]\d$/.test(event.target.value)) {
      reminderSettings.time = event.target.value;
      persistReminderSettings();
      queueReminderRefresh();
      return;
    }
    if (event.target.id === 'coelca-cost-file') {
      const file = event.target.files && event.target.files[0];
      const includesTax = $('[data-coelca-tax-mode]') && $('[data-coelca-tax-mode]').value === 'gross';
      event.target.value = '';
      if (file) importCoelcaCostFile(file, includesTax);
      return;
    }
    if (event.target.id === 'brand-logo-file') {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      readImageAsBrandLogo(file).then(logoData => { brandLogoDraft = logoData; updateBrandingPreview(); toast('Logo preparado. Guarda la identidad para aplicarlo.', 'good'); })
        .catch(error => { event.target.value = ''; toast(error.message || 'No se pudo preparar el logo.', 'bad'); });
      return;
    }
    if (event.target.matches('[data-catalog-group]')) { renderQuoteCatalog(event.target.form); return; }
    if (event.target.id === 'portal-share-language') { updateQuoteShareModal(event.target.value); return; }
    if (event.target.id === 'filter-select') { filterValue = event.target.value; render(); }
    if (event.target.id === 'island-filter') { islandFilter = event.target.value || 'all'; render(); }
    if (event.target.dataset.moveType) { moveRecord(event.target.dataset.moveType, event.target.dataset.id, event.target.value); return; }
    if (event.target.form && event.target.form.id === 'entity-form' && event.target.name === 'island') {
      const form = event.target.form;
      if (form.dataset.confirmedAddress !== undefined && event.target.value !== form.dataset.confirmedIsland) {
        delete form.dataset.confirmedAddress;
        ['latitude', 'longitude'].forEach(name => { form.elements.namedItem(name).value = ''; });
      }
      event.target.dataset.inherited = 'false';
      ['latitude', 'longitude'].forEach(name => {
        const coordinate = $('[name="' + name + '"]', event.target.form);
        if (coordinate && coordinate.dataset.inherited === 'true') {
          coordinate.value = '';
          coordinate.dataset.inherited = 'false';
        }
      });
    }
    if (event.target.form && event.target.form.id === 'entity-form' && event.target.name === 'workId') {
      const powerInput = $('[data-solar-bundle-power]', event.target.form);
      if (powerInput && powerInput.dataset.userSet !== 'true') powerInput.value = quotePowerForWork(event.target.value) || 5;
    }
    if (event.target.form && event.target.form.id === 'entity-form' && ['clientId', 'workId'].includes(event.target.name)) inheritSiteFields(event.target.form, event.target.name);
    if (event.target.id === 'restore-input') restoreFile(event.target.files && event.target.files[0]);
    if (event.target.matches('[data-solar-import]')) {
      const file = event.target.files && event.target.files[0];
      const workId = event.target.dataset.workId;
      event.target.value = '';
      importSolarResult(file, workId);
    }
    if (event.target.matches('[data-quote-field="category"]')) {
      const row = event.target.closest('.quote-line-card');
      const unit = row && $('[data-quote-field="unit"]', row);
      if (unit && unit.dataset.autoUnit !== 'false') unit.value = quoteDefaultUnit(event.target.value);
    }
    if (event.target.form && event.target.form.id === 'entity-form' && $('[data-quote-line-list]', event.target.form)) updateQuoteTotals(event.target.form);
  });
  document.addEventListener('focusin', event => {
    if (event.target.id === 'global-search-input' && event.target.value.trim()) renderGlobalSearch(event.target.value);
  });
  document.addEventListener('keydown', event => {
    const search = $('#global-search-input');
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      search.focus();
      search.select();
      renderGlobalSearch(search.value);
      return;
    }
    if (event.key === 'Escape' && (event.target === search || (event.target.closest && event.target.closest('.global-search-results')))) { closeGlobalSearch(false); search.focus(); return; }
    if (event.target === search && event.key === 'ArrowDown') {
      const first = $('.global-search-result');
      if (first) { event.preventDefault(); first.focus(); }
      return;
    }
    if (event.target.classList && event.target.classList.contains('global-search-result')) {
      const options = $$('.global-search-result');
      const index = options.indexOf(event.target);
      if (event.key === 'ArrowDown' && options[index + 1]) { event.preventDefault(); options[index + 1].focus(); return; }
      if (event.key === 'ArrowUp') { event.preventDefault(); (options[index - 1] || search).focus(); return; }
    }
    if (event.target === search && event.key === 'Enter') {
      const first = $('.global-search-result');
      if (first) { event.preventDefault(); first.click(); }
    }
  });
  $('#menu-toggle').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
  window.addEventListener('online', () => { if (cloudUser) syncCloud(false); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && cloudUser) syncCloud(false); });
  setInterval(() => { if (cloudUser && !document.hidden) syncCloud(false); }, 60000);
  window.__gestionClientesNativeSaveResult = (requestId, saved) => {
    const resolve = pendingNativeSaves.get(String(requestId));
    if (resolve) {
      pendingNativeSaves.delete(String(requestId));
      resolve(!!saved);
    } else if (!saved) toast('No se guardó el archivo.', 'bad');
  };
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    let updateWaiting = false;
    let refreshingForUpdate = false;
    let updateNoticeShown = false;
    const hasUnsubmittedChanges = () => $$('input,textarea,select').some(control => {
      if (control.disabled) return false;
      if (control.type === 'file') return Boolean(control.files && control.files.length);
      if (control.type === 'checkbox' || control.type === 'radio') return control.checked !== control.defaultChecked;
      if (control.tagName === 'SELECT') return Array.from(control.options).some(option => option.selected !== option.defaultSelected);
      return control.value !== control.defaultValue;
    });
    const refreshAfterUpdateWhenSafe = () => {
      if (!updateWaiting || refreshingForUpdate || document.hidden) return;
      if (hasUnsubmittedChanges()) {
        if (!updateNoticeShown) {
          updateNoticeShown = true;
          toast('Hay una actualización lista. Se aplicará al terminar tus cambios.', 'good');
        }
        return;
      }
      refreshingForUpdate = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!navigator.serviceWorker.controller || refreshingForUpdate) return;
      updateWaiting = true;
      setTimeout(refreshAfterUpdateWhenSafe, 350);
    });
    navigator.serviceWorker.register('./sw.js', { scope: './' })
      .then(registration => registration.update())
      .catch(err => console.warn('No se pudo activar el modo sin conexión.', err));
    setInterval(refreshAfterUpdateWhenSafe, 3000);
  }
  const reminderKey = KEY + '_reminders';
  const deliveryKey = reminderKey + '_shown';
  let reminderSettings = { enabled: false, time: '09:00' };
  try {
    const saved = JSON.parse(localStorage.getItem(reminderKey));
    if (saved && /^([01]\d|2[0-3]):[0-5]\d$/.test(saved.time)) reminderSettings = { enabled: saved.enabled === true, time: saved.time };
  } catch (_) { /* Use device defaults. */ }
  let reminderTimer;
  let previousNativePlan;
  let checkingReminders = false;
  function persistReminderSettings() {
    try { localStorage.setItem(reminderKey, JSON.stringify(reminderSettings)); }
    catch (_) { toast('El navegador no pudo guardar las preferencias de avisos.', 'bad'); }
  }
  function reminderPermission() {
    if (window.AndroidBridge?.getNotificationState) return window.AndroidBridge.getNotificationState() === 'Activados';
    return Boolean(window.GestionClientesDesktopBridge?.showReminder) || window.Notification?.permission === 'granted';
  }
  function renderReminderSettings() {
    const native = typeof window.AndroidBridge?.syncReminderPlan === 'function';
    const active = reminderSettings.enabled && reminderPermission();
    const status = active ? 'Avisos activados en este dispositivo.' : reminderSettings.enabled
      ? 'Permite las notificaciones en los ajustes del dispositivo o navegador.' : 'Avisos desactivados en este dispositivo.';
    return '<section class="card reminder-settings"><div><h2>Recordatorios</h2><p data-reminder-status role="status">' + status + '</p><small class="muted">' +
      (native ? 'Android avisa con la app cerrada para lo ya programado. El ahorro de batería puede retrasar los avisos.'
        : 'Los avisos se muestran mientras Gestión Clientes esté abierta.') +
      '</small></div><div class="location-actions"><label for="reminder-time">Resumen diario <input type="time" id="reminder-time" value="' + esc(reminderSettings.time) +
      '"></label><button type="button" class="btn btn-primary btn-sm" data-action="toggle-reminders">' +
      (active ? 'Desactivar avisos' : 'Activar avisos') + '</button></div></section>';
  }
  function refreshReminderSettings() {
    const settings = $('.reminder-settings');
    if (settings) settings.outerHTML = renderReminderSettings();
  }
  async function toggleReminders() {
    if (reminderSettings.enabled && reminderPermission()) reminderSettings.enabled = false;
    else {
      reminderSettings.enabled = true;
      if (window.AndroidBridge?.requestNotifications && !reminderPermission()) window.AndroidBridge.requestNotifications();
      else if (!reminderPermission() && window.Notification?.requestPermission) {
        try { await Notification.requestPermission(); } catch (_) { /* Permission UI may be unavailable. */ }
      }
    }
    persistReminderSettings();
    refreshReminderSettings();
    queueReminderRefresh();
  }
  function queueReminderRefresh() {
    clearTimeout(reminderTimer);
    reminderTimer = setTimeout(() => { void refreshReminders(); }, 120);
  }
  async function refreshReminders() {
    if (checkingReminders) return;
    const native = window.AndroidBridge;
    const now = new Date();
    const active = reminderSettings.enabled && reminderPermission() && !storageRecoveryRequired;
    const plan = active ? CORE.reminderPlan(CORE.reminderItems(data, outstanding), now, reminderSettings.time) : [];
    if (typeof native?.syncReminderPlan === 'function') {
      const serialized = JSON.stringify(plan);
      if (serialized !== previousNativePlan && native.syncReminderPlan(serialized)) previousNativePlan = serialized;
      return;
    }
    if (!active) return;
    checkingReminders = true;
    try {
      let shown = {};
      try { shown = JSON.parse(localStorage.getItem(deliveryKey)) || {}; } catch (_) { /* Continue without persisted delivery state. */ }
      for (const [key, when] of Object.entries(shown)) if (+now - when > 35 * 86400000) delete shown[key];
      const due = plan.filter(item => item.at <= +now && item.until > +now && !shown[item.key]);
      if (!due.length) return;
      const title = due.length === 1 ? due[0].title : 'Gestión Clientes · ' + due.length + ' avisos';
      const body = due.map(item => item.body).join(' · ').slice(0, 360);
      if (native?.showNotification) native.showNotification(title, body);
      else if (window.GestionClientesDesktopBridge?.showReminder) {
        if (!await window.GestionClientesDesktopBridge.showReminder(title, body)) return;
      } else {
        const registration = await navigator.serviceWorker?.getRegistration();
        if (registration) await registration.showNotification(title, { body, tag: due[0].key, icon: './icon-192.png' });
        else {
          const notice = new Notification(title, { body, tag: due[0].key });
          notice.onclick = () => { window.focus(); window.__gcOpenReminders(); };
        }
      }
      due.forEach(item => { shown[item.key] = +now; });
      localStorage.setItem(deliveryKey, JSON.stringify(shown));
    } catch (error) { console.warn('Avisos de Gestión Clientes:', error); }
    finally { checkingReminders = false; }
  }
  function reminderHeartbeat() {
    const date = dateKey();
    if (date !== today) {
      if (myDayDate === today) myDayDate = date;
      today = date;
      if (!$('#modal-root').children.length) render();
    }
    queueReminderRefresh();
  }
  window.__gcOpenReminders = () => { setView('myday'); return true; };
  window.__ivoryAndroidRefreshNotifications = () => { refreshReminderSettings(); reminderHeartbeat(); };
  window.addEventListener('focus', reminderHeartbeat);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reminderHeartbeat(); });
  setInterval(reminderHeartbeat, 30_000);
  queueReminderRefresh();

  applyTheme();
  updateNavigationState();
  render();
  if (storageRecoveredFromBridge) setTimeout(() => toast('Se recuperaron los datos desde la copia segura de este dispositivo.', 'good'), 250);
  if (storageRecoveryRequired) setTimeout(() => toast('Los datos necesitan recuperación. Restaura una copia JSON válida antes de editar.', 'bad'), 250);
  migrateInbox();
  initCloud();
})();
