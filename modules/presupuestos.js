(window.GestionClientesModules ||= Object.create(null))["presupuestos"] = function (app) {
  'use strict';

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

  function roundMoney(value) { return Math.round((app.num(value) + Number.EPSILON) * 100) / 100; }
  function quoteLineTotal(item) { return roundMoney(Math.max(0, app.num(item.quantity)) * Math.max(0, app.num(item.unitPrice))); }
  function coelcaCostRecordForLine(item) {
    const costs = app.data.company.coelcaCatalog || [];
    const reference = String(item && (item.coelcaReference || item.reference) || '').trim();
    if (reference) {
      const byReference = costs.find(row => String(row.reference || '').trim().toLowerCase() === reference.toLowerCase());
      if (byReference) return byReference;
    }
    const description = app.normalizeSearchText(item && item.description || '');
    const unit = app.normalizeSearchText(item && item.unit || '');
    if (!description) return null;
    return costs.find(row => app.normalizeSearchText(row.description) === description && app.normalizeSearchText(row.unit || 'ud') === unit) || null;
  }
  function quoteUnitCost(item) {
    if (!item) return null;
    if (item.unitCost != null && String(item.unitCost).trim() !== '') return Math.max(0, app.num(item.unitCost));
    const supplierRow = coelcaCostRecordForLine(item);
    if (supplierRow) return Math.max(0, app.num(supplierRow.unitCost));
    const description = app.normalizeSearchText(item.description || '');
    if (description.includes('oficial de 1 electricista') || description.includes('oficial 1 electricista')) return app.data.company.laborOfficialCost !== '' && app.data.company.laborOfficialCost != null ? Math.max(0, app.num(app.data.company.laborOfficialCost)) : 25.52;
    if (description.includes('ayudante electricista')) return app.data.company.laborHelperCost !== '' && app.data.company.laborHelperCost != null ? Math.max(0, app.num(app.data.company.laborHelperCost)) : 23.54;
    const catalogItem = SOLAR_QUOTE_CATALOG.find(row =>
      app.normalizeSearchText(row.description) === description && app.normalizeSearchText(row.unit || 'ud') === app.normalizeSearchText(item.unit || 'ud') && row.unitCost != null
    );
    return catalogItem ? Math.max(0, app.num(catalogItem.unitCost)) : null;
  }
  function quoteUnitCostSource(item) {
    if (item && item.unitCostSource) return String(item.unitCostSource);
    const supplierRow = coelcaCostRecordForLine(item);
    if (supplierRow) return 'Coelca · ' + (supplierRow.reference ? 'ref. ' + supplierRow.reference : 'coste importado') + (supplierRow.sourceFile ? ' · ' + supplierRow.sourceFile : '') + (supplierRow.sourceDate ? ' · tarifa ' + supplierRow.sourceDate : '');
    const description = app.normalizeSearchText(item && item.description || '');
    if (description.includes('oficial de 1 electricista') || description.includes('oficial 1 electricista')) return app.data.company.laborOfficialCost !== '' && app.data.company.laborOfficialCost != null ? 'Coste real oficial configurado por la empresa' : 'CYPE · coste directo de referencia (ajustable)';
    if (description.includes('ayudante electricista')) return app.data.company.laborHelperCost !== '' && app.data.company.laborHelperCost != null ? 'Coste real ayudante configurado por la empresa' : 'CYPE · coste directo de referencia (ajustable)';
    const catalogItem = SOLAR_QUOTE_CATALOG.find(row => app.normalizeSearchText(row.description) === description && row.unitCost != null);
    return catalogItem ? (SOLAR_PRICE_SOURCES[catalogItem.source] || {}).label || 'Coste de referencia' : '';
  }
  function quoteCostTotal(item) { return roundMoney(Math.max(0, app.num(item.quantity)) * Math.max(0, quoteUnitCost(item))); }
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
      app.num(item.quantity) <= 0 ||
      !String(item.unit || '').trim() ||
      item.invalidPrice ||
      item.unitPrice == null ||
      String(item.unitPrice).trim() === ''
    ).length;
    const costKnown = roundMoney(lines.reduce((sum, item) => item.invalidCost || quoteUnitCost(item) == null ? sum : sum + quoteCostTotal(item), 0));
    if (missingCosts || incompleteLines) return { state: 'incomplete', lineCount: lines.length, missingCosts, incompleteLines, costKnown };
    const grossProfit = roundMoney(app.num(base) - costKnown);
    return {
      state: 'ready',
      lineCount: lines.length,
      missingCosts: 0,
      incompleteLines: 0,
      costKnown,
      grossProfit,
      marginRate: app.num(base) > 0 ? Math.round(grossProfit / app.num(base) * 1000) / 10 : 0
    };
  }
  function quoteProfitSummaryMarkup() {
    return '<section class="quote-profit-summary" data-quote-profit-summary data-state="empty" aria-live="polite"><div class="quote-profit-head"><div><p class="eyebrow">CONTROL INTERNO · PRIVADO</p><h3>Rentabilidad estimada</h3><p data-profit-status>Importa la tarifa de Coelca o añade costes de compra para calcular tu beneficio.</p></div><span class="quote-profit-badge" data-profit-badge>Sin calcular</span></div><div class="quote-profit-metrics"><div><span data-profit-cost-label>Costes directos registrados</span><strong data-profit-cost>—</strong></div><div><span data-profit-gross-label>Beneficio bruto estimado</span><strong data-profit-gross>—</strong></div><div><span>Margen sobre la base</span><strong data-profit-margin>—</strong></div></div><p class="quote-profit-note">Base de venta sin IGIC menos los costes directos registrados. No incluye gastos generales, financiación ni impuestos sobre beneficios. Configura el coste real de tu equipo en Ajustes → Empresa; si lo dejas vacío se usan referencias CYPE. Los costes nunca se envían al cliente.</p></section>';
  }
  function updateQuoteProfitSummary(root, stats) {
    if (!root || !stats) return;
    root.dataset.state = stats.state;
    const status = app.$('[data-profit-status]', root);
    const badge = app.$('[data-profit-badge]', root);
    const costLabel = app.$('[data-profit-cost-label]', root);
    const cost = app.$('[data-profit-cost]', root);
    const grossLabel = app.$('[data-profit-gross-label]', root);
    const gross = app.$('[data-profit-gross]', root);
    const margin = app.$('[data-profit-margin]', root);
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
      if (cost) cost.textContent = stats.costKnown > 0 ? app.money(stats.costKnown) : '—';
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
    if (cost) cost.textContent = app.money(stats.costKnown);
    if (grossLabel) grossLabel.textContent = negative ? 'Pérdida bruta estimada' : 'Beneficio bruto estimado';
    if (gross) gross.textContent = app.money(Math.abs(stats.grossProfit));
    if (margin) margin.textContent = solarNumber(stats.marginRate) + '%';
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
    const headerKey = value => app.normalizeSearchText(value).replace(/[\s_-]+/g, '');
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
    const originalPriceHeader = unitCostIndex >= 0 ? app.normalizeSearchText(rows[headerIndex][unitCostIndex]) : '';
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
      const normalizedCost = app.CORE.normalizeSupplierCost(unitCost, { explicitNet: explicitNetPrice, explicitGross: explicitGrossPrice, rowSaysNet, rowSaysTaxIncluded, rowTaxRate: rowTaxNumber, fallbackTaxRate: app.data.company.taxRate, includesTax });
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
      const importedAt = app.nowIso();
      const filename = String(file.name || 'tarifa Coelca').slice(0, 100);
      const updated = (app.data.company.coelcaCatalog || []).slice();
      let added = 0;
      parsed.forEach(entry => {
        const existingIndex = updated.findIndex(item => entry.reference && item.reference
          ? String(item.reference).toLowerCase() === entry.reference.toLowerCase()
          : app.normalizeSearchText(item.description) === app.normalizeSearchText(entry.description) && app.normalizeSearchText(item.unit || 'ud') === app.normalizeSearchText(entry.unit));
        const previous = existingIndex >= 0 ? updated[existingIndex] : null;
        const record = Object.assign({}, previous || {}, entry, {
          id: previous && previous.id || 'coelca-' + app.uid(),
          source: 'coelca',
          sourceFile: filename,
          costBasis: 'net',
          importedAt,
          costReferenceUrl: SOLAR_PRICE_SOURCES.coelca.url
        });
        if (existingIndex >= 0) updated[existingIndex] = record;
        else { updated.push(record); added++; }
      });
      if (!app.commitChange(() => {
        app.data.company.coelcaCatalog = updated;
        app.data._meta.companyUpdated = Date.now();
      })) return;
      app.render();
      app.toast(parsed.length + ' costes Coelca importados (' + added + ' nuevos). El coste importado no cambia el precio de venta.', 'good');
    } catch (error) {
      app.toast(error && error.message || 'No se pudo leer la tarifa de Coelca.', 'bad');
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
    const items = (app.data.company.coelcaCatalog || []).slice().sort((a, b) => app.normalizeSearchText(a.description).localeCompare(app.normalizeSearchText(b.description), 'es'));
    const latest = items.reduce((result, item) => !result || String(item.importedAt || '') > String(result) ? item.importedAt : result, '');
    const rows = items.length ? '<div class="list">' + items.map(item => '<div class="row-item"><div class="row-main"><div class="row-title">' + app.esc(item.description) + '</div><div class="row-sub">' + app.esc([item.reference ? 'Ref. ' + item.reference : '', item.unit || 'ud', 'Coste de compra sin IGIC', item.sourceDate ? 'Tarifa ' + item.sourceDate : '', item.sourceFile || 'Tarifa Coelca'].filter(Boolean).join(' · ')) + '</div></div><div class="row-end"><strong class="row-amount">' + app.esc(app.money(item.unitCost)) + ' / ' + app.esc(item.unit || 'ud') + '</strong></div></div>').join('') + '</div>' : '<div class="empty-state"><strong>Aún no hay precios de Coelca</strong><p>Importa una tarifa o factura CSV una vez. Las partidas aparecerán después dentro de tus presupuestos con el coste de compra ya cargado.</p></div>';
    const updatedLabel = latest ? 'Última importación: ' + app.dateFmt(String(latest).slice(0, 10)) : 'Sin tarifas importadas';
    return app.header('PROVEEDOR', 'Ajustes', 'Costes de compra de Coelca para calcular tu beneficio real.') + nav +
      '<section class="card coelca-cost-card"><div class="card-head"><div><h2>Tarifa de compra · Coelca</h2><p>El coste se guarda aparte del precio que cobras al cliente. El beneficio se calcula como venta menos coste; los precios importados nunca se muestran al cliente.</p></div><span class="badge">' + items.length + ' productos</span></div>' +
      '<div class="coelca-import-actions"><label class="field"><span>¿Los precios del archivo incluyen IGIC?</span><select data-coelca-tax-mode><option value="net" selected>No, vienen sin IGIC</option><option value="gross">Sí, incluyen IGIC (' + app.esc(solarNumber(app.data.company.taxRate)) + '%)</option></select></label><div class="head-actions"><input id="coelca-cost-file" type="file" accept=".csv,.txt,text/csv,text/plain" hidden><button type="button" class="btn btn-primary" data-action="coelca-import-file">Importar tarifa CSV de Coelca</button><button type="button" class="btn" data-action="coelca-cost-template">Descargar plantilla</button></div></div>' +
      '<p class="modal-note coelca-cost-help">Formato recomendado: <strong>referencia;descripcion;unidad;coste_unitario_sin_igic</strong>. Lee el tipo de IGIC/IVA de cada fila cuando el CSV lo incluye; si no, usa el selector. Un encabezado que diga «sin IGIC», «neto» o «base» prevalece y evita descontar el impuesto dos veces. <a href="' + app.esc(SOLAR_PRICE_SOURCES.coelca.url) + '" target="_blank" rel="noopener">Abrir catálogo público de Coelca ↗</a>. ' + app.esc(updatedLabel) + '</p>' + rows +
      (items.length ? '<div class="head-actions"><button type="button" class="btn btn-danger btn-sm" data-action="coelca-clear-costs">Vaciar costes importados</button></div>' : '') + '</section>';
  }

  function quoteBreakdown(item) {
    const items = Array.isArray(item.items) ? item.items : [];
    if (!items.length) return '<div class="quote-legacy-note">Este registro todavía no tiene partidas detalladas. Pulsa «Editar» para añadir horas, desplazamientos y materiales.</div>' + quoteSolarSummary(item);
    const rows = items.map(line => '<tr><td>' + app.esc(line.category || 'Otros') + '</td><td>' + app.esc(line.description || '') + '</td><td class="numeric">' + app.esc(app.num(line.quantity).toLocaleString('es-ES')) + '</td><td>' + app.esc(line.unit || 'ud') + '</td><td class="numeric">' + app.esc(app.money(line.unitPrice)) + '</td><td class="numeric">' + app.esc(app.money(quoteLineTotal(line))) + '</td></tr>').join('');
    return '<section class="quote-breakdown"><div class="card-head"><div><h3>Desglose de partidas</h3><p>Mano de obra, desplazamientos, materiales y otros conceptos.</p></div></div><div class="table-wrap"><table><thead><tr><th>Tipo</th><th>Descripción</th><th class="numeric">Cantidad</th><th>Unidad</th><th class="numeric">Precio / unidad</th><th class="numeric">Importe</th></tr></thead><tbody>' + rows + '</tbody><tfoot><tr><th colspan="5">Base imponible</th><th class="numeric">' + app.esc(app.money(item.amount)) + '</th></tr><tr><th colspan="5">' + app.esc(item.taxName || 'IGIC') + ' (' + app.esc(app.num(item.taxRate)) + '%)</th><th class="numeric">' + app.esc(app.money(app.taxAmount(item))) + '</th></tr><tr class="quote-total-row"><th colspan="5">TOTAL</th><th class="numeric">' + app.esc(app.money(app.total(item))) + '</th></tr></tfoot></table></div></section>' + quoteSolarSummary(item);
  }

  function quoteMaterialRows(quote) {
    const grouped = new Map();
    (Array.isArray(quote && quote.items) ? quote.items : []).forEach(line => {
      if (!['material', 'materiales', 'suministro', 'suministros'].includes(app.normalizeSearchText(line.category || ''))) return;
      const description = String(line.description || '').trim();
      const unit = String(line.unit || 'ud').trim() || 'ud';
      const quantity = Math.max(0, app.num(line.quantity));
      if (!description || !quantity) return;
      const reference = String(line.coelcaReference || line.reference || '').trim();
      const key = [app.normalizeSearchText(description), app.normalizeSearchText(unit), reference.toLowerCase()].join('|');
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
    const work = app.data.works.find(row => row.id === quote.workId);
    const body = materials.length ? materials.map(row => '<tr><td><strong>' + app.esc(row.description) + '</strong>' + (row.reference ? '<small class="material-reference">Ref. ' + app.esc(row.reference) + '</small>' : '') + '</td><td class="numeric">' + app.esc(row.quantity.toLocaleString('es-ES')) + '</td><td>' + app.esc(row.unit) + '</td><td class="numeric">' + (row.unitCost == null ? '<span class="muted">Pendiente</span>' : app.esc(app.money(row.unitCost))) + '</td><td class="numeric">' + (row.costTotal == null ? '<span class="muted">Pendiente</span>' : app.esc(app.money(row.costTotal))) + '</td></tr>').join('') : '<tr><td colspan="5" class="muted">Este presupuesto todavía no contiene partidas de material. Añádelas con la categoría «Material» para generar la lista.</td></tr>';
    const pendingCosts = materials.filter(row => row.costTotal == null).length;
    return '<section class="quote-materials-panel"><div class="card-head"><div><p class="eyebrow">USO INTERNO · APROVISIONAMIENTO</p><h3>Material para preparar o pedir</h3><p>' + app.esc(work ? work.name : 'Lista del presupuesto') + (materials.length ? ' · ' + materials.length + (materials.length === 1 ? ' partida agrupada' : ' partidas agrupadas') : '') + '</p></div><button type="button" class="btn btn-sm btn-primary" data-action="export-quote-materials" data-id="' + app.esc(quote.id) + '"' + (materials.length ? '' : ' disabled') + '>Descargar lista CSV</button></div><div class="table-wrap"><table><thead><tr><th>Material / referencia</th><th class="numeric">Cantidad</th><th>Unidad</th><th class="numeric">Coste unitario interno</th><th class="numeric">Coste total interno</th></tr></thead><tbody>' + body + '</tbody></table></div><p class="material-list-note">Esta lista no aparece en el presupuesto del cliente. ' + (pendingCosts ? pendingCosts + (pendingCosts === 1 ? ' partida no tiene coste de compra completo; importa la tarifa de Coelca o completa el coste antes de calcular el margen.' : ' partidas no tienen coste de compra completo; importa la tarifa de Coelca o completa los costes antes de calcular el margen.') : 'Los costes mostrados son internos y proceden de los costes registrados en esta empresa.') + '</p></section>';
  }

  async function exportQuoteMaterials(id) {
    const quote = app.data.quotes.find(row => row.id === id);
    if (!quote) return;
    const materials = quoteMaterialRows(quote);
    if (!materials.length) return app.toast('Este presupuesto no tiene materiales para exportar.', 'bad');
    const work = app.data.works.find(row => row.id === quote.workId);
    const client = app.data.clients.find(row => row.id === quote.clientId);
    const rows = [
      ['Obra', work && work.name || ''], ['Cliente', client && (client.company || client.name) || ''], ['Presupuesto', quote.number || quote.title || ''],
      [], ['Material', 'Referencia proveedor', 'Cantidad', 'Unidad', 'Coste unitario interno', 'Coste total interno', 'Estado']
    ];
    materials.forEach(row => rows.push([row.description, row.reference, row.quantity, row.unit, row.unitCost == null ? '' : row.unitCost, row.costTotal == null ? '' : row.costTotal, 'Pendiente de preparar/pedir']));
    const csv = '\ufeff' + rows.map(row => row.map(app.csvEscape).join(';')).join('\r\n');
    const safeWorkName = String(work && work.name || quote.number || quote.title || 'presupuesto').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9-]+/gi, '-').replace(/^-|-$/g, '').slice(0, 60) || 'presupuesto';
    const fileName = 'materiales-' + safeWorkName + '-' + app.today + '.csv';
    const saved = await app.download(fileName, csv, 'text/csv;charset=utf-8');
    app.toast(saved ? 'Lista de ' + materials.length + (materials.length === 1 ? ' material guardada.' : ' materiales guardada.') : 'No se pudo guardar la lista de materiales.', saved ? 'good' : 'bad');
  }

  function quoteSolarSummary(quote) {
    const work = app.data.works.find(row => row.id === quote.workId);
    const result = work && work.solarStudy && work.solarStudy.result;
    if (!result || !Array.isArray(result.monthly) || !result.monthly.length) return '';
    const solarConfig = work.solarStudy.config || result.config || {};
    const approximateSolarLocation = /approx|localidad|cercano/i.test([solarConfig.locationSource, solarConfig.locationQuality].join(' '));
    const left = result.monthly.slice(0, 6);
    const right = result.monthly.slice(6, 12);
    const monthRows = Array.from({ length: Math.max(left.length, right.length) }, (_, index) => {
      const a = left[index];
      const b = right[index];
      return '<tr><td>' + app.esc(a ? monthName(a.month) : '') + '</td><td class="numeric">' + app.esc(a ? solarNumber(a.energyKwh) + ' kWh' : '') + '</td><td>' + app.esc(b ? monthName(b.month) : '') + '</td><td class="numeric">' + app.esc(b ? solarNumber(b.energyKwh) + ' kWh' : '') + '</td></tr>';
    }).join('');
    return '<section class="quote-solar-summary"><div class="card-head"><div><p class="eyebrow">ANÁLISIS DE LA OBRA</p><h3>Producción solar estimada · PVGIS</h3><p>Resultado calculado para esta ubicación con el sistema descrito.</p></div><span class="badge">PVGIS 5.3</span></div><div class="solar-quote-stats"><div><span>Producción anual</span><strong>' + app.esc(solarNumber(result.annualKwh)) + ' kWh</strong></div><div><span>Rendimiento</span><strong>' + app.esc(solarNumber(result.specificYield)) + ' kWh/kWp</strong></div><div><span>Potencia instalada</span><strong>' + app.esc(solarNumber(solarConfig.peakPower || result.config && result.config.peakPower)) + ' kWp</strong></div><div><span>Radiación anual</span><strong>' + app.esc(solarNumber(result.annualIrradiation)) + ' kWh/m²</strong></div></div><div class="table-wrap solar-month-table"><table><thead><tr><th>Mes</th><th class="numeric">Producción</th><th>Mes</th><th class="numeric">Producción</th></tr></thead><tbody>' + monthRows + '</tbody></table></div><p class="solar-source-note">Fuente: PVGIS 5.3, Comisión Europea (JRC), ubicación ' + app.esc(solarNumber(result.latitude)) + ', ' + app.esc(solarNumber(result.longitude)) + '. Producción media estimada; el resultado final depende de sombras, instalación y consumo real.</p>' + (approximateSolarLocation ? '<p class="solar-location-warning"><strong>Ubicación aproximada:</strong> ' + app.esc(solarConfig.locationQuality || 'el punto no coincide necesariamente con el tejado') + '. Revisa el punto en GRAFCAN antes de usar esta estimación.</p>' : '') + '</section>';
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
    const client = app.data.clients.find(row => row.id === quote.clientId);
    const work = app.data.works.find(row => row.id === quote.workId);
    const study = work && work.solarStudy && work.solarStudy.result;
    const brand = app.normalizeBranding(app.data.company.branding);
    return {
      version: 1,
      company: { name: app.data.company.name || 'Nuestra empresa', phone: app.data.company.phone || '', email: app.data.company.email || '', brand: { appName: brand.appName, primaryColor: brand.primaryColor, secondaryColor: brand.secondaryColor, monogram: brand.monogram, iconShape: brand.iconShape } },
      clientName: client && (client.name || client.company) || '',
      quote: { title: quote.title || 'Propuesta de trabajo', number: quote.number || '', date: quote.date || '', validUntil: quote.validUntil || '', taxName: quote.taxName || 'IGIC', taxRate: app.num(quote.taxRate), amount: app.num(quote.amount), total: app.total(quote), clientTerms: quote.clientTerms || '', items: (Array.isArray(quote.items) ? quote.items : []).map(line => ({ category: line.category || 'Otros', description: app.CORE.customerMaterialDescription(line.customerDescription || line.description) || line.category || 'Partida', quantity: app.num(line.quantity), unit: line.unit || 'ud', unitPrice: app.num(line.unitPrice), amount: quoteLineTotal(line) })) },
      solar: study ? { annualKwh: app.num(study.annualKwh), specificYield: app.num(study.specificYield), annualIrradiation: app.num(study.annualIrradiation), peakPower: app.num(study.config && study.config.peakPower), monthly: (study.monthly || []).map(row => ({ month: app.num(row.month), energyKwh: app.num(row.energyKwh) })) } : null
    };
  }

  function quotePortalUrl(token, language) {
    const url = new URL(CLIENT_PORTAL_BASE_URL);
    url.searchParams.set('lang', ['en', 'de'].includes(language) ? language : 'es');
    url.searchParams.set('share', String(token || ''));
    return url.href;
  }

  function quoteShareText(quote, link, language) {
    const client = app.data.clients.find(row => row.id === quote.clientId);
    const name = client && (client.name || client.company);
    if (language === 'en') return 'Hello' + (name ? ' ' + name : '') + ', here is our proposal “' + (quote.title || 'Work proposal') + '”: ' + link;
    if (language === 'de') return 'Guten Tag' + (name ? ' ' + name : '') + ', hier ist unser Angebot „' + (quote.title || 'Arbeitsangebot') + '“: ' + link;
    return 'Hola' + (name ? ' ' + name : '') + ', te comparto el presupuesto «' + (quote.title || 'propuesta de trabajo') + '»: ' + link;
  }

  function updateQuoteShareModal(language) {
    const root = app.$('#modal-root');
    const quoteId = app.$('.quote-share-modal', root) && app.$('.quote-share-modal', root).dataset.quoteId;
    const quote = quoteId && app.data.quotes.find(row => row.id === quoteId);
    if (!quote) return;
    const link = root.dataset.shareUrl || '';
    const message = link ? quoteShareText(quote, link, language) : '';
    const client = app.data.clients.find(row => row.id === quote.clientId);
    const phone = client && client.phone ? app.phoneDigits(client.phone) : '';
    const whatsapp = 'https://wa.me/' + (phone.length >= 11 ? phone : '') + '?text=' + encodeURIComponent(message);
    const subject = (language === 'en' ? 'Proposal · ' : language === 'de' ? 'Angebot · ' : 'Presupuesto · ') + (quote.number || quote.title || 'Gestión Clientes');
    const email = (client && client.email ? client.email : '') + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(message);
    const input = app.$('#portal-share-url', root);
    const preview = app.$('#portal-share-preview', root);
    const whatsappLink = app.$('#portal-share-whatsapp', root);
    const emailLink = app.$('#portal-share-email', root);
    if (input) input.value = link;
    if (preview) { preview.href = link || '#'; preview.hidden = !link; }
    if (whatsappLink) { whatsappLink.href = link ? whatsapp : '#'; whatsappLink.hidden = !link; }
    if (emailLink) { emailLink.href = link ? 'mailto:' + email : '#'; emailLink.hidden = !link; }
    const copyButton = app.$('[data-action="copy-quote-link"]', root);
    if (copyButton) copyButton.disabled = !link;
    const status = app.$('#quote-share-status', root);
    if (status) status.textContent = !app.cloudUser ? 'Inicia sesión en la sincronización privada para crear y revocar enlaces.' : link ? 'Enlace seguro creado. Caduca en 90 días y puedes revocarlo desde esta ficha.' : 'Crea un enlace individual. Las notas internas y los costes de compra no se comparten.';
  }

  function renderQuoteShareRecords(quote) {
    const shares = Array.isArray(quote.secureShares) ? quote.secureShares : [];
    if (!shares.length) return '<p class="modal-note">Aún no hay enlaces creados para este presupuesto.</p>';
    return '<div class="quote-share-record-list">' + shares.slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).map(share => {
      const revoked = !!share.revokedAt;
      const expired = !!share.expiresAt && new Date(share.expiresAt).getTime() <= Date.now();
      const state = revoked ? 'Revocado' : expired ? 'Caducado' : 'Activo · vence ' + app.dateFmt(String(share.expiresAt || '').slice(0, 10));
      return '<div class="quote-share-record"><span><strong>' + app.esc(state) + '</strong><small>Creado ' + app.esc(app.dateFmt(String(share.createdAt || '').slice(0, 10))) + '</small></span>' + (!revoked && !expired ? '<button type="button" class="tiny-btn danger" data-action="revoke-quote-link" data-id="' + app.esc(share.id) + '" data-quote-id="' + app.esc(quote.id) + '">Revocar</button>' : '') + '</div>';
    }).join('') + '</div>';
  }

  function quoteReview(item) {
    const lines = quoteItemsForForm(item);
    const descriptions = new Set();
    const issues = [];
    lines.forEach((line, i) => {
      const description = String(line.description || '').trim();
      const name = app.normalizeSearchText(description);
      const prefix = 'Partida ' + (i + 1) + (description ? ' · ' + description : '');
      if (!description || !(app.num(line.quantity) > 0) || app.parsedNumber(line.unitPrice) == null) issues.push(prefix + ': faltan datos.');
      else if (app.num(line.unitPrice) === 0) issues.push(prefix + ': precio a cero.');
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
    const snapshot = Object.fromEntries(app.FIELDS.quote.map(([key]) => [key, item[key]]));
    return app.clone({ ...snapshot, amount: item.amount, items: quoteItemsForForm(item) });
  }

  function quoteRevisionMarkup(quote) {
    const revisions = Array.isArray(quote.revisions) ? quote.revisions.filter(revision => typeof revision?.at === 'string' && Array.isArray(revision.snapshot?.items)) : [];
    const current = quoteItemsForForm(quote);
    return '<section class="context-panel quote-internal"><h3>Revisiones del presupuesto</h3>' + (revisions.length ? revisions.map(revision => {
      const lines = revision.snapshot.items;
      const row = line => line ? [line.description, line.quantity + ' ' + line.unit, app.money(line.unitPrice)].join(' · ') : '—';
      const differences = Array.from({ length: Math.max(lines.length, current.length) }, (_, i) => [row(lines[i]), row(current[i])])
        .filter(([before, after]) => before !== after).map(([before, after]) => '<li>' + app.esc(before) + ' → ' + app.esc(after) + '</li>').join('');
      return '<details><summary>' + app.esc(app.dateFmt(revision.at.slice(0, 10))) + ' · ' + app.money(quoteBase(lines)) + ' de base</summary>' +
        (differences ? '<ul>' + differences + '</ul>' : '<p>Las partidas coinciden con la versión actual.</p>') +
        '<button class="btn btn-sm" type="button" data-action="quote-restore-revision" data-id="' + app.esc(quote.id) + '" data-index="' + quote.revisions.indexOf(revision) + '">Revisar para recuperar</button></details>';
    }).join('') : '<p>Las revisiones se guardan al modificar el presupuesto.</p>') + '</section>';
  }

  function quoteActualCostMarkup(quote) {
    if (!quote.workId) return '';
    const expenses = app.data.expenses.filter(expense => expense.workId === quote.workId);
    const base = quoteBase(quoteItemsForForm(quote));
    const categories = new Map();
    for (const expense of expenses) {
      const category = expense.category || 'Otros';
      categories.set(category, (categories.get(category) || 0) + app.num(expense.amount));
    }
    const actual = [...categories.values()].reduce((sum, amount) => sum + amount, 0);
    return '<section class="context-panel quote-internal"><h3>Presupuesto y gastos de la obra</h3>' +
      '<p>Base de este presupuesto: <strong>' + app.money(base) + '</strong>. Los gastos corresponden a toda la obra vinculada.</p>' +
      (expenses.length ? '<ul>' + [...categories].map(([label, amount]) => '<li>' + app.esc(label) + ' · ' + app.money(amount) + '</li>').join('') +
      '</ul><p>Gastos registrados: <strong>' + app.money(actual) + '</strong> · Diferencia sobre la base: <strong>' + app.money(base - actual) + '</strong></p>' :
      '<p>Todavía no hay gastos registrados para esta obra.</p>') + '</section>';
  }

  async function invokeQuoteWorker(body) {
    const config = window.GESTION_CLIENTES_SUPABASE_CONFIG || {};
    const sessionResult = await app.supa.auth.getSession();
    const token = sessionResult.data?.session?.access_token;
    if (!token || !config.quoteWorkerUrl) throw new Error('Sesión o Worker no disponible.');
    const response = await fetch(config.quoteWorkerUrl, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'omit'
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Error del Worker.');
    return result;
  }

  async function loadQuoteResponses(root, quoteId) {
    const panel = app.$('[data-quote-responses]', root);
    if (!app.supa || !app.cloudUser || !app.canUseCloudData(app.cloudUser)) return;
    panel.textContent = 'Consultando respuestas…';
    try {
      const result = await invokeQuoteWorker({ action: 'responses', quoteId });
      if (result.error) throw result.error;
      const responses = result.responses || [];
      if (!responses.length) {
        panel.textContent = 'Todavía no hay respuestas del cliente.';
        return;
      }
      panel.innerHTML = responses.map(share => {
        const response = share.customer_response || { decision: share.customer_decision, comment: share.customer_comment, submittedAt: share.responded_at };
        const date = app.dateFmt(String(response.submittedAt || '').slice(0, 10));
        const sentDate = app.dateFmt(String(share.created_at || '').slice(0, 10));
        return '<article class="quote-share-record"><div><strong>' +
          app.esc(response.decision === 'accepted' ? 'Propuesta aceptada' : 'Cambios solicitados') +
          '</strong><p>' + app.esc(date + ' · Enlace creado el ' + sentDate) + '</p>' +
          (response.comment ? '<p>' + app.esc(response.comment) + '</p>' : '') + '</div></article>';
      }).join('');
    } catch (_) {
      panel.textContent = 'No se pudieron consultar las respuestas del cliente.';
    }
  }

  function openQuoteShare(quoteId) {
    const quote = app.data.quotes.find(row => row.id === quoteId);
    if (!quote) return app.toast('No se encontró el presupuesto para compartir.', 'bad');
    const client = app.data.clients.find(row => row.id === quote.clientId);
    const modal = '<div class="modal-backdrop" data-action="backdrop"><section class="modal quote-share-modal" data-quote-id="' + app.esc(quoteId) + '" role="dialog" aria-modal="true" aria-labelledby="quote-share-title"><div class="modal-head"><h2 id="quote-share-title">Compartir propuesta con el cliente</h2><button type="button" class="close-btn" data-action="close-modal" aria-label="Cerrar">×</button></div><div class="modal-body"><div class="share-proposal-intro"><span class="share-proposal-icon">▤</span><div><strong>' + app.esc(quote.title || 'Propuesta de trabajo') + '</strong><p>' + app.esc((client && (client.name || client.company) || 'Cliente') + (quote.number ? ' · ' + quote.number : '') + ' · Total ' + app.money(app.total(quote))) + '</p></div></div><div class="field"><label for="portal-share-language">Idioma inicial</label><select id="portal-share-language"><option value="es" selected>Español</option><option value="en">English</option><option value="de">Deutsch</option></select></div><p class="share-link-note">El enlace seguro muestra solo la propuesta y los datos de contacto de tu empresa. No incluye notas internas ni costes. Caduca en 90 días y puedes revocarlo cuando quieras. Necesitas iniciar sesión y tener activada la función privada de Supabase.</p><div class="field share-link-field"><label for="portal-share-url">Enlace de la propuesta</label><input id="portal-share-url" type="url" readonly placeholder="Crea un enlace seguro para compartir"></div><div class="share-proposal-actions"><button type="button" class="btn btn-primary" data-action="create-quote-link">Crear enlace seguro · 90 días</button><button type="button" class="btn" data-action="copy-quote-link" disabled>Copiar enlace</button><a class="btn" id="portal-share-preview" href="#" target="_blank" rel="noopener" hidden>Vista previa</a><a class="btn" id="portal-share-whatsapp" href="#" target="_blank" rel="noopener" hidden>Preparar WhatsApp</a><a class="btn" id="portal-share-email" href="#" hidden>Preparar correo</a></div><p class="modal-note" id="quote-share-status"></p><div class="quote-share-existing"><h3>Enlaces de este presupuesto</h3>' + renderQuoteShareRecords(quote) + '</div><section><h3>Respuestas del cliente</h3><div data-quote-responses aria-live="polite">Inicia sesión para consultar las respuestas.</div></section><p class="modal-note">WhatsApp y correo se preparan para que revises el mensaje y lo envíes tú. No se envía nada automáticamente.</p></div></section></div>';
    const modalRoot = app.$('#modal-root');
    modalRoot.innerHTML = modal;
    updateQuoteShareModal('es');
    loadQuoteResponses(app.$('.quote-share-modal', modalRoot), quoteId);
  }

  async function createQuoteShare() {
    const root = app.$('.quote-share-modal', app.$('#modal-root'));
    const quote = root && app.data.quotes.find(row => row.id === root.dataset.quoteId);
    if (!quote) return;
    if (!app.supa || !app.cloudUser) return app.toast('Inicia sesión en la sincronización privada para crear un enlace revocable.', 'bad');
    if (!app.canUseCloudData(app.cloudUser)) return app.toast(app.accountMismatch, 'bad');
    const button = app.$('[data-action="create-quote-link"]', root);
    if (button) { button.disabled = true; button.textContent = 'Creando enlace…'; }
    try {
      const result = await invokeQuoteWorker({ action: 'create', quoteId: quote.id, payload: quotePortalPayload(quote) });
      if (!result.token || !result.id || !result.expiresAt) throw new Error('La función no devolvió un enlace completo.');
      const share = { id: result.id, createdAt: app.nowIso(), expiresAt: result.expiresAt, revokedAt: '' };
      const saved = app.commitChange(() => { quote.secureShares = (quote.secureShares || []).concat(share); quote.updatedAt = app.nowIso(); });
      if (!saved) {
        await invokeQuoteWorker({ action: 'revoke', shareId: result.id });
        return;
      }
      const language = (app.$('#portal-share-language', root) || {}).value || 'es';
      root.dataset.shareUrl = quotePortalUrl(result.token, language);
      const list = app.$('.quote-share-existing', root);
      if (list) list.innerHTML = '<h3>Enlaces de este presupuesto</h3>' + renderQuoteShareRecords(quote);
      updateQuoteShareModal(language);
      app.toast('Enlace seguro creado. Caduca el ' + app.dateFmt(String(result.expiresAt).slice(0, 10)) + '.', 'good');
    } catch (error) {
      console.error('No se pudo crear el enlace seguro.', error);
      app.toast('No se pudo crear el enlace revocable. Comprueba que el Worker de Cloudflare esté desplegado y que has iniciado sesión.', 'bad');
    } finally {
      const currentButton = app.$('[data-action="create-quote-link"]', app.$('#modal-root'));
      if (currentButton) { currentButton.disabled = false; currentButton.textContent = 'Crear enlace seguro · 90 días'; }
    }
  }

  async function revokeQuoteShare(quoteId, shareId) {
    if (!app.supa || !app.cloudUser) return app.toast('Inicia sesión para revocar este enlace.', 'bad');
    if (!app.canUseCloudData(app.cloudUser)) return app.toast(app.accountMismatch, 'bad');
    const quote = app.data.quotes.find(row => row.id === quoteId);
    const share = quote && (quote.secureShares || []).find(row => row.id === shareId);
    if (!share || !confirm('El enlace dejará de mostrar el presupuesto. ¿Revocarlo ahora?')) return;
    try {
      await invokeQuoteWorker({ action: 'revoke', shareId });
      if (!app.commitChange(() => { share.revokedAt = app.nowIso(); quote.updatedAt = app.nowIso(); })) return;
      const root = app.$('.quote-share-modal', app.$('#modal-root'));
      const list = app.$('.quote-share-existing', root);
      if (list) list.innerHTML = '<h3>Enlaces de este presupuesto</h3>' + renderQuoteShareRecords(quote);
      app.toast('Enlace revocado.', 'good');
    } catch (error) {
      console.error('No se pudo revocar el enlace.', error);
      app.toast('No se pudo revocar el enlace. Comprueba la conexión con Cloudflare.', 'bad');
    }
  }

  async function copyQuoteLink() {
    const input = app.$('#portal-share-url');
    if (!input) return;
    input.focus();
    input.select();
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(input.value);
      else if (!document.execCommand('copy')) throw new Error('No se pudo acceder al portapapeles.');
      app.toast('Enlace de la propuesta copiado.', 'good');
    } catch (_) {
      app.toast('Selecciona el enlace y cópialo para compartirlo.', 'bad');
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
    const lineCostTotal = resolvedUnitCost == null ? null : roundMoney(Math.max(0, app.num(item.quantity)) * resolvedUnitCost);
    const lineProfit = lineCostTotal == null || item.unitPrice == null || String(item.unitPrice).trim() === '' ? null : roundMoney(quoteLineTotal(item) - lineCostTotal);
    const unitCostSource = quoteUnitCostSource(item);
    const coelcaReference = item.coelcaReference || item.reference || '';
    const priceReference = item.priceReference || '';
    const priceReferenceUrl = item.priceReferenceUrl || '';
    const priceRange = item.priceRange || '';
    const priceReferenceNote = item.priceReferenceNote || '';
    const autoUnit = unit === quoteDefaultUnit(category) ? 'true' : 'false';
    const categories = ['Mano de obra', 'Desplazamiento', 'Material', 'Otros'];
    const lineId = 'quote-line-' + app.uid();
    return '<article class="quote-line-card" data-quote-line-row><div class="quote-line-grid">' +
      '<div class="field"><label for="' + lineId + '-category">Tipo de partida</label><select id="' + lineId + '-category" data-quote-field="category">' + categories.map(x => '<option' + (x === category ? ' selected' : '') + '>' + app.esc(x) + '</option>').join('') + '</select></div>' +
      '<div class="field quote-description"><label for="' + lineId + '-description">Descripción</label><input id="' + lineId + '-description" data-quote-field="description" type="text" value="' + app.esc(item.description || '') + '" placeholder="Ej.: Instalación, desplazamiento a obra, cemento"></div>' +
      '<div class="field quote-description"><label for="' + lineId + '-customer-description">Descripción visible para el cliente</label><input id="' + lineId + '-customer-description" data-quote-field="customerDescription" type="text" value="' + app.esc(item.customerDescription || '') + '" placeholder="Opcional · texto para el PDF y el enlace"></div>' +
      '<div class="field"><label for="' + lineId + '-quantity">Cantidad</label><input id="' + lineId + '-quantity" data-quote-field="quantity" type="number" min="0.01" step="0.01" value="' + app.esc(item.quantity == null ? '' : item.quantity) + '" placeholder="0"></div>' +
      '<div class="field"><label for="' + lineId + '-unit">Unidad</label><input id="' + lineId + '-unit" data-quote-field="unit" type="text" data-auto-unit="' + autoUnit + '" value="' + app.esc(unit) + '" placeholder="horas, km, ud"></div>' +
      '<div class="field"><label for="' + lineId + '-price">Precio de venta / unidad (€)</label><input id="' + lineId + '-price" data-quote-field="unitPrice" type="text" inputmode="decimal" autocomplete="off" value="' + app.esc(item.unitPrice == null ? '' : item.unitPrice) + '" placeholder="0,00"></div>' +
      '<div class="field quote-line-cost-field"><label for="' + lineId + '-cost">Coste de compra / unidad (€)</label><input id="' + lineId + '-cost" data-quote-field="unitCost" type="text" inputmode="decimal" autocomplete="off" value="' + app.esc(unitCost) + '" placeholder="Coste Coelca"><span class="hint">' + app.esc(unitCostSource ? 'Fuente: ' + unitCostSource + '. Solo para tu margen; no se comparte.' : 'Coste Coelca o de otro proveedor; solo interno.') + '</span></div>' +
      '<div class="quote-line-total-wrap"><span>Venta de la partida</span><strong data-quote-line-total>0,00 €</strong><span>Coste total</span><strong data-quote-line-cost>' + (lineCostTotal == null ? 'Pendiente' : app.esc(app.money(lineCostTotal))) + '</strong><span>Beneficio bruto</span><strong data-quote-line-profit>' + (lineProfit == null ? 'Pendiente' : app.esc(app.money(lineProfit))) + '</strong></div>' +
      '</div><div class="quote-line-actions"><span class="muted small">Cantidad × precio de venta. El coste de Coelca y el beneficio son solo internos.</span>' + (priceReference ? '<small class="quote-line-reference">Referencia ' + app.esc(priceRange ? priceRange + ' · ' : '') + (priceReferenceUrl ? '<a href="' + app.esc(app.safeHref(priceReferenceUrl)) + '" target="_blank" rel="noopener">' + app.esc(priceReference) + ' ↗</a>' : app.esc(priceReference)) + (priceReferenceNote ? ' · ' + app.esc(priceReferenceNote) : '') + '</small>' : '') + '<button type="button" class="tiny-btn" data-action="save-quote-line-to-catalog">Guardar en mi catálogo</button><button type="button" class="tiny-btn danger" data-action="remove-quote-line" aria-label="Quitar esta partida">Quitar partida</button></div><input type="hidden" data-quote-field="unitCostSource" value="' + app.esc(unitCostSource) + '"><input type="hidden" data-quote-field="coelcaReference" value="' + app.esc(coelcaReference) + '"><input type="hidden" data-quote-field="priceReference" value="' + app.esc(priceReference) + '"><input type="hidden" data-quote-field="priceReferenceUrl" value="' + app.esc(priceReferenceUrl) + '"><input type="hidden" data-quote-field="priceRange" value="' + app.esc(priceRange) + '"><input type="hidden" data-quote-field="priceReferenceNote" value="' + app.esc(priceReferenceNote) + '"></article>';
  }
  function quoteItemsForForm(item) {
    if (Array.isArray(item.items) && item.items.length) return app.clone(item.items).map(line => {
      if (line.unitCost != null && String(line.unitCost).trim() !== '') return line;
      const cost = quoteUnitCost(line);
      return cost == null ? line : Object.assign({}, line, { unitCost: cost, unitCostSource: quoteUnitCostSource(line) });
    });
    if (app.num(item.amount) > 0) return [{ category: 'Otros', description: item.title || 'Importe anterior sin desglose', quantity: 1, unit: 'servicio', unitPrice: app.num(item.amount) }];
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
    const list = app.$('[data-quote-line-list]', form);
    const snapshot = () => ({
      base: original?.updatedAt || '',
      fields: Object.fromEntries(new FormData(form)),
      lines: Array.from(list.children, row => Object.fromEntries(
        app.$$('[data-quote-field]', row).map(input => [input.dataset.quoteField, input.value])))
    });
    let draft;
    try { draft = JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) { /* Storage is optional. */ }
    if (draft && Array.isArray(draft.lines) && draft.fields && draft.base === (original?.updatedAt || '')) {
      const notice = document.createElement('div');
      notice.className = 'context-panel';
      notice.innerHTML = '<p>Hay un borrador guardado en este dispositivo.</p><button type="button" class="btn btn-sm">Recuperar borrador</button>';
      app.$('.modal-body', form).prepend(notice);
      app.$('button', notice).addEventListener('click', () => {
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
    const fields = app.FIELDS.quote;
    const basic = ['clientId', 'title', 'workId', 'sendBy'].map(name => fields.find(field => field[0] === name));
    const options = fields.filter(field => !basic.includes(field));
    return '<section aria-labelledby="quote-client-heading"><h3 id="quote-client-heading">1. Cliente y trabajo</h3>' +
      app.formFieldsMarkup('quote', item, basic) + '</section>' +
      '<details class="quote-options"><summary>Fecha, IGIC, condiciones y notas</summary>' +
      app.formFieldsMarkup('quote', item, options) + '</details>' +
      quoteEditorMarkup(item.items, true, item.workId);
  }

  function quotePowerForWork(workId) {
    const work = app.data.works.find(row => row.id === workId);
    const study = work && work.solarStudy || {};
    const config = study.config || (study.result && study.result.config) || {};
    return app.num(config.peakPower);
  }
  function quoteCatalogMarkup(workId) {
    const initialPower = quotePowerForWork(workId) || 5;
    const personalCount = (app.data.company.quoteCatalog || []).length;
    const coelcaCount = (app.data.company.coelcaCatalog || []).length;
    const allCount = SOLAR_QUOTE_CATALOG.length + personalCount + coelcaCount;
    return '<section class="quote-catalog" aria-label="Catálogo fotovoltaico de partidas"><div class="quote-catalog-head"><div><p class="eyebrow">CATÁLOGO FOTOVOLTAICO</p><strong id="quote-catalog-heading" tabindex="-1">Partidas preparadas para tus presupuestos</strong><p>Selecciona productos sueltos o genera un desglose inicial desde los kWp de PVGIS. Los artículos importados de Coelca ya incluyen tu coste de compra.</p></div><span class="quote-catalog-count">' + allCount + ' partidas</span></div>' +
      '<div class="solar-bundle-tools"><div><p class="eyebrow">GENERADOR DE DESGLOSE</p><strong id="quote-solar-heading" tabindex="-1">Generar desglose solar</strong><p>Usa la potencia del estudio PVGIS asociado a la obra. Si no hay estudio, parte de 5 kWp. Las cantidades se pueden cambiar.</p></div><div class="solar-bundle-fields"><div class="field"><label>Potencia FV (kWp)</label><input type="number" min="1" max="20" step="0.1" value="' + app.esc(initialPower) + '" data-solar-bundle-power></div><div class="field"><label>Inversor</label><select data-solar-bundle-inverter><option value="hybrid" selected>Híbrido (preparado para batería)</option><option value="string">String (sin batería)</option></select></div><div class="field"><label>Cubierta</label><select data-solar-bundle-roof><option value="tile" selected>Teja</option><option value="flat">Plana lastrada</option><option value="sheet">Chapa / sándwich</option><option value="slate">Pizarra / teja especial</option><option value="carport">Pérgola / marquesina</option></select></div><div class="field"><label>Batería</label><select data-solar-bundle-battery><option value="0" selected>Sin batería</option><option value="5">5 kWh</option><option value="10">10 kWh</option><option value="15">15 kWh</option></select></div></div><button type="button" class="btn btn-primary btn-sm" data-action="add-solar-quote-bundle">＋ Añadir desglose FV sugerido</button></div>' +
      '<div class="quote-catalog-tools"><div class="field"><label for="quote-catalog-search">Buscar partidas</label><input id="quote-catalog-search" type="search" data-catalog-search placeholder="Panel, inversor, batería, cable, hora, IGIC…" autocomplete="off"></div><div class="field"><label for="quote-catalog-group">Ver por grupo</label><select id="quote-catalog-group" data-catalog-group><option value="todas" selected>Todo el catálogo (' + allCount + ')</option><option value="frecuentes">Más utilizadas</option><option value="kits">Kits llave en mano</option><option value="modulos">Paneles</option><option value="inversores">Inversores y optimizadores</option><option value="baterias">Baterías y almacenamiento</option><option value="estructuras">Estructuras y cubiertas</option><option value="electricos">Cableado, cuadros y protecciones</option><option value="equipos">Cargadores y gestión energética</option><option value="montaje">Mano de obra y medios auxiliares</option><option value="gestion">Desplazamientos y trámites</option><option value="mantenimiento">Mantenimiento y postventa</option><option value="obramat">OBRAMAT · Canarias (IGIC)</option><option value="coelca">Costes importados de Coelca (' + coelcaCount + ')</option><option value="personal">Mis partidas guardadas (' + personalCount + ')</option></select></div></div><div class="quote-catalog-status"><strong data-catalog-result-count role="status" aria-live="polite"></strong><button type="button" class="btn btn-sm btn-primary" data-action="show-all-quote-catalog">Mostrar todas (' + allCount + ')</button></div><p class="quote-catalog-warning" data-catalog-warning hidden>Este pack llave en mano incluye el suministro y los trabajos habituales. No lo combines con esas mismas partidas desglosadas.</p><div class="quote-catalog-results" data-catalog-results></div><div class="quote-catalog-footer"><h4 id="quote-reference-heading" tabindex="-1">Referencias de precios</h4><p>Los costes de compra Coelca se importan desde tu tarifa o factura, se guardan aparte del precio de venta y se reutilizan aquí. Consulta las fuentes para revisar tus precios.</p><div class="quote-source-links"><a href="' + app.esc(SOLAR_PRICE_SOURCES.canary.url) + '" target="_blank" rel="noopener">precios publicados en Canarias</a><a href="' + app.esc(SOLAR_PRICE_SOURCES.market.url) + '" target="_blank" rel="noopener">Desglose FV</a><a href="' + app.esc(SOLAR_PRICE_SOURCES.preoc.url) + '" target="_blank" rel="noopener">PREOC</a><a href="' + app.esc(SOLAR_PRICE_SOURCES.cype.url) + '" target="_blank" rel="noopener">CYPE</a><a href="' + app.esc(SOLAR_PRICE_SOURCES.ciec.url) + '" target="_blank" rel="noopener">CIEC Canarias 2026</a></div><p>Los precios son orientativos. CYPE muestra coste directo: indica tu precio de venta. Revisa las cantidades sugeridas, la cubierta, los recorridos, el stock, el transporte y el IGIC. Si usas un kit llave en mano, evita añadir de nuevo los trabajos que ya incluye.</p></div></section>';
  }
  function quoteCatalogItems() {
    const personal = (app.data.company.quoteCatalog || []).map(item => Object.assign({}, item, { group: 'personal', personal: true, source: 'custom' }));
    const coelca = (app.data.company.coelcaCatalog || []).map(item => Object.assign({}, item, { group: 'coelca', category: item.category || 'Material', personal: false, source: 'coelca', unitPrice: 0, costOnly: true, sourceNote: 'Coste de compra importado de Coelca. Indica el precio de venta al cliente.' }));
    return SOLAR_QUOTE_CATALOG.concat(personal, coelca);
  }
  function customCatalogPriceFor(item) {
    if (item && item.personal) return item;
    return (app.data.company.quoteCatalog || []).find(saved => app.normalizeSearchText(saved.description) === app.normalizeSearchText(item.description) && app.normalizeSearchText(saved.unit) === app.normalizeSearchText(item.unit)) || null;
  }
  function catalogEffectivePrice(item) {
    const saved = customCatalogPriceFor(item);
    if (!saved && item && item.costOnly) return quoteUnitCost(item) == null ? app.num(item.unitPrice) : quoteUnitCost(item);
    return saved ? app.num(saved.unitPrice) : app.num(item.unitPrice);
  }
  function quoteCatalogCardMarkup(item) {
    const source = Object.assign({}, SOLAR_PRICE_SOURCES[item.source], item.sourceUrl ? { url: item.sourceUrl } : {});
    const savedPrice = customCatalogPriceFor(item);
    const costOnly = !!(item.costOnly && !savedPrice);
    const sourceLabel = savedPrice ? 'Tu tarifa guardada aplicada' : source.label || 'Precio de referencia';
    return '<article class="quote-catalog-card"><div class="quote-catalog-card-copy"><span class="quote-catalog-type">' + app.esc(item.category) + '</span><strong>' + app.esc(item.description) + '</strong><small>' + app.esc(item.range || item.sourceCode || (item.reference ? 'Ref. Coelca ' + item.reference : '')) + '</small></div><div class="quote-catalog-card-bottom"><div><strong>' + app.esc(app.money(catalogEffectivePrice(item))) + '</strong><span>' + (costOnly ? (item.source === 'coelca' ? 'coste Coelca / ' : 'coste directo / ') + app.esc(item.unit) : 'por ' + app.esc(item.unit)) + '</span></div><button type="button" class="btn btn-sm btn-primary" data-action="add-catalog-quote-line" data-catalog-id="' + app.esc(item.id) + '">' + (costOnly ? 'Añadir coste' : 'Añadir') + '</button></div><small class="quote-catalog-source">' + (savedPrice ? app.esc(sourceLabel) + (source.url ? ' · referencia: <a href="' + app.esc(source.url) + '" target="_blank" rel="noopener">' + app.esc(source.label || 'precio de referencia') + ' ↗</a>' : '') : source.url ? '<a href="' + app.esc(source.url) + '" target="_blank" rel="noopener">' + app.esc(source.label) + ' ↗</a>' : app.esc(sourceLabel)) + (item.sourceNote ? ' · ' + app.esc(item.sourceNote) : '') + '</small>' + (item.personal ? '<button type="button" class="tiny-btn danger" data-action="remove-saved-quote-catalog-item" data-catalog-id="' + app.esc(item.id) + '">Quitar de mi catálogo</button>' : '') + '</article>';
  }
  function renderQuoteCatalog(form) {
    const results = app.$('[data-catalog-results]', form);
    if (!results) return;
    const group = (app.$('[data-catalog-group]', form) || {}).value || 'todas';
    const search = app.normalizeSearchText((app.$('[data-catalog-search]', form) || {}).value || '');
    const allItems = quoteCatalogItems();
    const featuredIds = ['kit-3kwp', 'kit-5kwp', 'kit-5kwp-battery', 'panel-tier1', 'inverter-hybrid', 'battery-5kwh', 'structure-tile', 'protection-kit-1ph', 'cable-set-kwp', 'smart-meter', 'wiring-protection', 'mounting-labor', 'legalization', 'travel-visit'];
    const items = allItems.filter(item => {
      const inGroup = group === 'todas' || item.group === group || (group === 'frecuentes' && (item.featured || featuredIds.includes(item.id))) || (group === 'personal' && item.personal) || (group === 'obramat' && item.source === 'obramat');
      const haystack = app.normalizeSearchText([item.description, item.category, item.unit, item.range, item.sourceNote, item.source, item.sourceCode, item.reference].join(' '));
      return inGroup && (!search || haystack.includes(search));
    });
    results.innerHTML = items.length ? items.map(quoteCatalogCardMarkup).join('') : '<p class="quote-catalog-empty">No hay partidas en este grupo todavía. Añade una partida a mano y pulsa «Guardar en mi catálogo» para reutilizarla en próximos presupuestos.</p>';
    const resultCount = app.$('[data-catalog-result-count]', form);
    if (resultCount) resultCount.textContent = 'Mostrando ' + items.length + ' de ' + allItems.length + ' partidas';
    const warning = app.$('[data-catalog-warning]', form);
    if (warning) warning.hidden = group !== 'kits' && !items.some(item => item.group === 'kits');
  }
  function suggestedCatalogQuantity(item, form, powerOverride) {
    const workId = (app.$('[name="workId"]', form) || {}).value;
    const power = app.num(powerOverride) || quotePowerForWork(workId);
    if (item.quantityRule === 'panels' && power > 0) return Math.max(1, Math.ceil(power * 1000 / (app.num(item.panelWp) || 450)));
    if (item.quantityRule === 'panelKits4' && power > 0) return Math.max(1, Math.ceil(Math.ceil(power * 1000 / (app.num(item.panelWp) || 450)) / 4));
    if (item.quantityRule === 'kwp' && power > 0) return Math.round(power * 100) / 100;
    return item.defaultQuantity || 1;
  }
  function catalogLineForItem(item, form, quantity) {
    const source = Object.assign({}, SOLAR_PRICE_SOURCES[item.source], item.sourceUrl ? { url: item.sourceUrl } : {});
    const saved = customCatalogPriceFor(item);
    const costOnly = !!(item.costOnly && !saved);
    const currentSupplierCost = item.source === 'coelca' ? quoteUnitCost(item) : null;
    const normalizedDescription = app.normalizeSearchText(item.description || '');
    const laborCost = normalizedDescription.includes('oficial de 1 electricista') || normalizedDescription.includes('oficial 1 electricista')
      ? app.data.company.laborOfficialCost : normalizedDescription.includes('ayudante electricista') ? app.data.company.laborHelperCost : '';
    const configuredLaborCost = laborCost !== '' && laborCost != null ? Math.max(0, app.num(laborCost)) : null;
    const suggestedQuantity = item.quantityRule ? suggestedCatalogQuantity(item, form) : saved && saved.defaultQuantity || item.defaultQuantity || 1;
    const unitCost = currentSupplierCost != null ? currentSupplierCost : saved && saved.unitCost != null ? saved.unitCost : configuredLaborCost != null ? configuredLaborCost : quoteUnitCost(item);
    const unitCostSource = currentSupplierCost != null ? quoteUnitCostSource(item) : saved && saved.unitCostSource || (configuredLaborCost != null ? 'Coste horario real configurado por la empresa' : quoteUnitCostSource(item) || (costOnly ? source.label || 'Coste directo de referencia' : ''));
    return { category: item.category || 'Otros', description: item.description, customerDescription: saved?.customerDescription || item.customerDescription || '', quantity: quantity == null ? suggestedQuantity : quantity, unit: item.unit || 'ud', unitPrice: costOnly ? '' : catalogEffectivePrice(item), unitCost, unitCostSource, coelcaReference: item.reference || '', priceReference: saved ? 'Mi tarifa guardada' : source.label || '', priceReferenceUrl: source.url || '', priceRange: saved ? '' : item.range || '', priceReferenceNote: costOnly ? (item.sourceNote || 'Coste directo de referencia.') + ' Indica el precio de venta que cobrarás al cliente.' : saved ? 'Se ha aplicado tu precio de venta guardado; el coste se conserva para calcular el margen.' : item.sourceNote || '' };
  }
  function addCatalogQuoteLine(form, catalogId) {
    if (!form) return;
    const item = quoteCatalogItems().find(entry => entry.id === catalogId);
    const list = app.$('[data-quote-line-list]', form);
    if (!item || !list) return;
    const line = catalogLineForItem(item, form);
    const blank = Array.from(list.children).find(row => !(app.$('[data-quote-field="description"]', row) || {}).value && !(app.$('[data-quote-field="quantity"]', row) || {}).value && !(app.$('[data-quote-field="unitPrice"]', row) || {}).value);
    if (blank) blank.outerHTML = quoteLineMarkup(line);
    else list.insertAdjacentHTML('beforeend', quoteLineMarkup(line));
    updateQuoteTotals(form);
    app.toast('Partida añadida al desglose.', 'good');
  }
  function addSolarQuoteBundle(form) {
    const list = form && app.$('[data-quote-line-list]', form);
    if (!list) return;
    const power = app.num((app.$('[data-solar-bundle-power]', form) || {}).value);
    if (power < 1 || power > 20) return app.toast('El desglose automático admite instalaciones de 1 a 20 kWp. Para potencias mayores, usa las partidas del catálogo.', 'bad');
    const batteryKwh = app.num((app.$('[data-solar-bundle-battery]', form) || {}).value);
    const inverterType = batteryKwh > 0 ? 'hybrid' : ((app.$('[data-solar-bundle-inverter]', form) || {}).value || 'hybrid');
    const inverterPower = [3, 5, 8, 10, 15, 20].find(value => value >= power) || 20;
    const inverterId = inverterType === 'hybrid' ? (inverterPower === 5 ? 'inverter-hybrid' : 'inverter-hybrid-' + inverterPower) : (inverterPower === 5 ? 'inverter-string' : 'inverter-string-' + inverterPower);
    const roofId = ({ tile: 'structure-tile', flat: 'structure-flat', sheet: 'structure-sheet', slate: 'structure-slate', carport: 'structure-carport' })[(app.$('[data-solar-bundle-roof]', form) || {}).value] || 'structure-tile';
    const singlePhase = inverterPower <= 5;
    const panelCount = Math.ceil(power * 1000 / 450);
    const definitions = [
      ['panel-tier1', panelCount], [inverterId, 1], [roofId, panelCount],
      ['cable-set-kwp', power], [singlePhase ? 'protection-kit-1ph' : 'protection-kit-3ph', 1],
      ['grounding-kit', 1], ['smart-meter', 1], ['mounting-labor', power],
      [power <= 10 ? 'legalization' : 'technical-project-10kw', 1], ['travel-visit', 1]
    ];
    if (batteryKwh > 0) definitions.splice(6, 0, ['battery-supply-5kwh', Math.ceil(batteryKwh / 5)], ['battery-retrofit-labor', 1]);
    const existingItems = Array.from(list.children).filter(row => (app.$('[data-quote-field="description"]', row) || {}).value || (app.$('[data-quote-field="quantity"]', row) || {}).value || (app.$('[data-quote-field="unitPrice"]', row) || {}).value);
    if (!existingItems.length) list.innerHTML = '';
    const lines = definitions.map(([id, quantity]) => {
      const item = SOLAR_QUOTE_CATALOG.find(entry => entry.id === id);
      return item ? quoteLineMarkup(catalogLineForItem(item, form, quantity)) : '';
    }).join('');
    list.insertAdjacentHTML('beforeend', lines);
    updateQuoteTotals(form);
    app.toast('Desglose FV sugerido añadido: ' + panelCount + ' paneles para ' + solarNumber(power) + ' kWp. Revisa cada cantidad y precio.', 'good');
  }
  function saveQuoteLineToCatalog(form, row) {
    if (!form || !row) return;
    const category = (app.$('[data-quote-field="category"]', row) || {}).value || 'Otros';
    const description = ((app.$('[data-quote-field="description"]', row) || {}).value || '').trim();
    const unit = ((app.$('[data-quote-field="unit"]', row) || {}).value || '').trim();
    const priceRaw = ((app.$('[data-quote-field="unitPrice"]', row) || {}).value || '').trim();
    const costRaw = ((app.$('[data-quote-field="unitCost"]', row) || {}).value || '').trim();
    const quantity = app.num((app.$('[data-quote-field="quantity"]', row) || {}).value) || 1;
    if (!description || !unit || !priceRaw || app.num(priceRaw) < 0) return app.toast('Completa descripción, unidad y precio antes de guardar esta partida.', 'bad');
    const saved = (app.data.company.quoteCatalog || []).slice();
    const existing = saved.find(item => app.normalizeSearchText(item.description) === app.normalizeSearchText(description) && app.normalizeSearchText(item.unit) === app.normalizeSearchText(unit));
    const catalogItem = { id: existing && existing.id || 'personal-' + app.uid(), group: 'personal', personal: true, category, description, customerDescription: app.$('[data-quote-field="customerDescription"]', row).value.trim(), unit, unitPrice: app.num(priceRaw), unitCost: costRaw === '' ? null : app.num(costRaw), unitCostSource: (app.$('[data-quote-field="unitCostSource"]', row) || {}).value || '', defaultQuantity: quantity, source: 'custom', sourceNote: 'Tarifa guardada por la empresa. Puedes editar el precio de venta y el coste de compra en cada presupuesto.' };
    if (!app.commitChange(() => {
      const current = app.data.company.quoteCatalog || [];
      const index = current.findIndex(item => item.id === catalogItem.id);
      if (index >= 0) current[index] = catalogItem; else current.push(catalogItem);
      app.data.company.quoteCatalog = current;
      app.data._meta.companyUpdated = Date.now();
    })) return;
    const group = app.$('[data-catalog-group]', form);
    const search = app.$('[data-catalog-search]', form);
    if (group) group.value = 'personal';
    if (search) search.value = '';
    renderQuoteCatalog(form);
    app.toast(existing ? 'Tarifa actualizada en tu catálogo.' : 'Partida guardada para próximos presupuestos.', 'good');
  }
  function removeSavedQuoteCatalogItem(catalogId, form) {
    const item = (app.data.company.quoteCatalog || []).find(entry => entry.id === catalogId);
    if (!item || !confirm('¿Quitar «' + item.description + '» de tus partidas guardadas? Los presupuestos ya creados no cambiarán.')) return;
    if (!app.commitChange(() => { app.data.company.quoteCatalog = (app.data.company.quoteCatalog || []).filter(entry => entry.id !== catalogId); app.data._meta.companyUpdated = Date.now(); })) return;
    if (form) renderQuoteCatalog(form);
    app.toast('Partida quitada de tu catálogo.', 'good');
  }
  function quoteItemsFromForm(form) {
    const items = [];
    let incomplete = false;
    app.$$('.quote-line-card', form).forEach(row => {
      const category = app.$('[data-quote-field="category"]', row).value;
      const description = app.$('[data-quote-field="description"]', row).value.trim();
      const customerDescription = app.$('[data-quote-field="customerDescription"]', row).value.trim();
      const quantityRaw = app.$('[data-quote-field="quantity"]', row).value.trim();
      const unit = app.$('[data-quote-field="unit"]', row).value.trim();
      const priceRaw = app.$('[data-quote-field="unitPrice"]', row).value.trim();
      const costRaw = String((app.$('[data-quote-field="unitCost"]', row) || {}).value || '').trim();
      if (!description && !quantityRaw && !priceRaw && !costRaw) return;
      const quantity = app.num(quantityRaw);
      const unitPrice = app.parsedNumber(priceRaw);
      const unitCost = costRaw === '' ? null : app.parsedNumber(costRaw);
      if (!description || !quantityRaw || !unit || !priceRaw || quantity <= 0 || unitPrice == null || unitPrice < 0 || (costRaw !== '' && (unitCost == null || unitCost < 0))) { incomplete = true; return; }
      items.push({ category, description, customerDescription, quantity, unit, unitPrice, unitCost, unitCostSource: (app.$('[data-quote-field="unitCostSource"]', row) || {}).value || '', coelcaReference: (app.$('[data-quote-field="coelcaReference"]', row) || {}).value || '', priceReference: (app.$('[data-quote-field="priceReference"]', row) || {}).value || '', priceReferenceUrl: (app.$('[data-quote-field="priceReferenceUrl"]', row) || {}).value || '', priceRange: (app.$('[data-quote-field="priceRange"]', row) || {}).value || '', priceReferenceNote: (app.$('[data-quote-field="priceReferenceNote"]', row) || {}).value || '' });
    });
    if (incomplete) return { error: 'Revisa cada partida: usa importes válidos (por ejemplo, 1.234,50), una cantidad mayor que cero y completa descripción, unidad y precio de venta.' };
    if (!items.length) return { error: 'Añade al menos una partida detallada al presupuesto.' };
    return { items };
  }
  function updateQuoteTotals(form) {
    if (!form) return;
    const rate = Math.max(0, app.num((app.$('[name="taxRate"]', form) || {}).value));
    let base = 0;
    const profitLines = [];
    app.$$('.quote-line-card', form).forEach(row => {
      const description = (app.$('[data-quote-field="description"]', row) || {}).value || '';
      const quantityRaw = (app.$('[data-quote-field="quantity"]', row) || {}).value || '';
      const unit = (app.$('[data-quote-field="unit"]', row) || {}).value || '';
      const priceRaw = (app.$('[data-quote-field="unitPrice"]', row) || {}).value || '';
      const costRaw = (app.$('[data-quote-field="unitCost"]', row) || {}).value || '';
      const quantity = Math.max(0, app.num((app.$('[data-quote-field="quantity"]', row) || {}).value));
      const parsedPrice = app.parsedNumber(priceRaw);
      const parsedCost = String(costRaw).trim() ? app.parsedNumber(costRaw) : null;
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
      const totalLabel = app.$('[data-quote-line-total]', row);
      if (totalLabel) totalLabel.textContent = app.money(lineTotal);
      const costLabel = app.$('[data-quote-line-cost]', row);
      if (costLabel) costLabel.textContent = lineCost == null ? 'Pendiente' : app.money(lineCost);
      const profitLabel = app.$('[data-quote-line-profit]', row);
      if (profitLabel) {
        profitLabel.textContent = lineProfit == null ? 'Pendiente' : app.money(lineProfit);
        profitLabel.dataset.state = lineProfit == null ? 'pending' : lineProfit < 0 ? 'loss' : 'profit';
      }
    });
    base = roundMoney(base);
    const tax = roundMoney(base * rate / 100);
    const baseLabel = app.$('[data-quote-base]', form);
    const taxLabel = app.$('[data-quote-tax]', form);
    const totalLabel = app.$('[data-quote-total]', form);
    const rateLabel = app.$('[data-quote-tax-rate]', form);
    if (baseLabel) baseLabel.textContent = app.money(base);
    if (taxLabel) taxLabel.textContent = app.money(tax);
    if (totalLabel) totalLabel.textContent = app.money(base + tax);
    const stickyTotal = app.$('[data-quote-footer-total]', form);
    if (stickyTotal) stickyTotal.textContent = app.money(base + tax);
    if (rateLabel) rateLabel.textContent = String(rate).replace('.', ',');
    updateQuoteProfitSummary(app.$('[data-quote-profit-summary]', form), quoteProfitStats(profitLines, base));
  }
  function addQuoteLine(form) {
    const list = app.$('[data-quote-line-list]', form);
    if (!list) return;
    list.insertAdjacentHTML('beforeend', quoteLineMarkup({ category: 'Otros', description: '', quantity: '', unit: 'ud', unitPrice: '' }));
    updateQuoteTotals(form);
    const description = app.$('[data-quote-field="description"]', list.lastElementChild);
    if (description) description.focus();
  }

  function syncQuoteRelatedData(quote, previous, time) {
    if (!quote || !previous) return false;
    let changed = false;
    const sharedFields = ['title', 'clientId', 'workId', 'amount', 'taxRate', 'taxName', 'items'];
    const previousValues = {};
    const nextValues = {};
    sharedFields.forEach(field => { previousValues[field] = previous[field]; nextValues[field] = quote[field]; });
    app.data.invoices.filter(invoice => invoice.sourceQuoteId === quote.id && invoice.status === 'Borrador').forEach(invoice => {
      changed = app.syncLinkedFields(invoice, previousValues, nextValues, time, false) || changed;
    });
    if (quote.status === 'Aceptada' && quote.workId) {
      const work = app.data.works.find(item => item.id === quote.workId);
      if (work) {
        const previousAmount = previous.amount == null ? '' : previous.amount;
        const budgetFollowsQuote = work.budgetSourceQuoteId === quote.id || work.budget == null || work.budget === '' || app.sameLinkedValue('budget', work.budget, previousAmount);
        if (budgetFollowsQuote) {
          const nextBudget = app.num(quote.amount);
          if (!app.sameLinkedValue('budget', work.budget, nextBudget) || work.budgetSourceQuoteId !== quote.id) {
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

  function handlePresupuestosAction(action, target) {
    if (action === 'remove-saved-quote-catalog-item') { removeSavedQuoteCatalogItem(target.dataset.catalogId, target.closest('form')); return true; }
    if (action === 'show-all-quote-catalog') {
      const form = target.closest('form');
      const group = app.$('[data-catalog-group]', form);
      const search = app.$('[data-catalog-search]', form);
      if (group) group.value = 'todas';
      if (search) search.value = '';
      renderQuoteCatalog(form);
      return true;
    }
    if (action === 'coelca-import-file') { const input = app.$('#coelca-cost-file'); if (input) input.click(); return true; }
    if (action === 'coelca-cost-template') { downloadCoelcaCostTemplate(); return true; }
    if (action === 'coelca-clear-costs') {
      if (!confirm('¿Vaciar los costes Coelca importados? Las partidas y presupuestos guardados no se borrarán.')) return true;
      if (app.commitChange(() => { app.data.company.coelcaCatalog = []; app.data._meta.companyUpdated = Date.now(); })) { app.render(); app.toast('Tarifa Coelca eliminada. Los costes ya guardados en presupuestos se conservan.', 'good'); }
      return true;
    }
    if (action === 'quote-jump') {
      const section = document.getElementById(target.dataset.section);
      if (section && target.closest('form')?.contains(section)) {
        section.focus({ preventScroll: true });
        section.scrollIntoView({ block: 'start' });
      }
      return true;
    }
    if (action === 'add-quote-line') { addQuoteLine(target.closest('form')); return true; }
    if (action === 'add-catalog-quote-line') { addCatalogQuoteLine(target.closest('form'), target.dataset.catalogId); return true; }
    if (action === 'add-solar-quote-bundle') { addSolarQuoteBundle(target.closest('form')); return true; }
    if (action === 'save-quote-line-to-catalog') { saveQuoteLineToCatalog(target.closest('form'), target.closest('.quote-line-card')); return true; }
    if (action === 'remove-quote-line') {
      const form = target.closest('form');
      const row = target.closest('.quote-line-card');
      const list = form && app.$('[data-quote-line-list]', form);
      if (row && list) {
        row.remove();
        if (!list.children.length) list.innerHTML = quoteLineMarkup({ category: 'Mano de obra', description: '', quantity: '', unit: 'horas', unitPrice: '' });
        updateQuoteTotals(form);
      }
      return true;
    }
    if (action === 'share-quote') {
      const quote = app.data.quotes.find(item => item.id === target.dataset.id);
      if (quote) openQuoteShare(quote.id);
      return true;
    }
    if (action === 'quote-restore-revision') {
      const quote = app.data.quotes.find(item => item.id === target.dataset.id);
      const revision = quote?.revisions?.[Number(target.dataset.index)];
      if (revision?.snapshot?.items) app.openForm('quote', quote.id, revision.snapshot);
      return true;
    }
    if (action === 'create-quote-link') { createQuoteShare(); return true; }
    if (action === 'revoke-quote-link') { revokeQuoteShare(target.dataset.quoteId, target.dataset.id); return true; }
    if (action === 'copy-quote-link') { copyQuoteLink(); return true; }
    if (action === 'export-quote-materials') { exportQuoteMaterials(target.dataset.id); return true; }
    return false;
  }

  return {
    handlePresupuestosAction,
    confirmQuoteReview,
    importCoelcaCostFile,
    monthName,
    quoteActualCostMarkup,
    quoteBase,
    quoteBreakdown,
    quoteDefaultUnit,
    quoteDraftKey,
    quoteEditorMarkup,
    quoteFormMarkup,
    quoteItemsForForm,
    quoteItemsFromForm,
    quoteLineTotal,
    quoteMaterialsMarkup,
    quotePowerForWork,
    quoteProfitStats,
    quoteProfitSummaryMarkup,
    quoteRevisionMarkup,
    quoteSnapshot,
    renderCoelcaCostSettings,
    renderQuoteCatalog,
    roundMoney,
    solarNumber,
    syncQuoteRelatedData,
    updateQuoteProfitSummary,
    updateQuoteShareModal,
    updateQuoteTotals,
    wireQuoteDraft
  };
};
