(window.GestionClientesModules ||= Object.create(null))["ubicaciones"] = function (app) {
  'use strict';

  const CANARY_ISLANDS = ['Gran Canaria', 'Tenerife', 'Lanzarote', 'Fuerteventura', 'La Palma', 'La Gomera', 'El Hierro', 'La Graciosa'];
  const GRAFCAN_CONFIG_URL = 'https://www.grafcan.es/files/wmsjson/callejero_v10.json';
  const PVGIS_CALC_URL = 'https://re.jrc.ec.europa.eu/api/v5_3/PVcalc';
  const CARTOCIUDAD_CANDIDATES_URL = 'https://www.cartociudad.es/geocoder/api/geocoder/candidates';
  const CARTOCIUDAD_FIND_URL = 'https://www.cartociudad.es/geocoder/api/geocoder/find';
  const CANARIAS_GEOCODER_URL = 'https://datos.canarias.es/api/estadisticas/georref/api/v1/search';

  const ISLAND_CENTERS = {
    'Gran Canaria': [27.96, -15.57], Tenerife: [28.27, -16.64], Lanzarote: [29.03, -13.64], Fuerteventura: [28.36, -14.05],
    'La Palma': [28.66, -17.86], 'La Gomera': [28.12, -17.22], 'El Hierro': [27.74, -18.03], 'La Graciosa': [29.23, -13.50]
  };

  function siteCoordinates(record) {
    if (!record || record.latitude == null || record.longitude == null || record.latitude === '' || record.longitude === '') return null;
    const latitude = Number(String(record.latitude).replace(',', '.'));
    const longitude = Number(String(record.longitude).replace(',', '.'));
    return Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? [latitude, longitude] : null;
  }
  function siteIsland(record, relatedWork, client) { return (record && record.island) || (relatedWork && relatedWork.island) || (client && client.island) || ''; }
  function solarWorkLocation(work, client) {
    const lead = app.data.leads.find(row => row.id === work.sourceLeadId || (client && row.id === client.sourceLeadId)) || null;
    const address = work.address || (client && client.address) || (lead && lead.address) || '';
    const sameAddress = (left, right) => !!left && !!right && app.normalizeSearchText(left) === app.normalizeSearchText(right);
    const workHasAddress = !!String(work.address || '').trim();
    const clientCoordinatesMatch = !workHasAddress || sameAddress(work.address, client && client.address);
    const leadCoordinatesMatch = !workHasAddress || sameAddress(work.address, lead && lead.address);
    const coords = siteCoordinates(work) || (clientCoordinatesMatch && siteCoordinates(client)) || (leadCoordinatesMatch && siteCoordinates(lead)) || null;
    return { address, island: work.island || (client && client.island) || (lead && lead.island) || '', coords, lead };
  }
  function inferCanaryIsland(address, preferredIsland) {
    const text = app.normalizeSearchText(address);
    const preferred = app.normalizeSearchText(preferredIsland);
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
      if (text.includes(app.normalizeSearchText(island))) return island;
      if ((clues[island] || []).some(clue => text.includes(app.normalizeSearchText(clue)))) return island;
    }
    for (const island of CANARY_ISLANDS) if (preferred.includes(app.normalizeSearchText(island))) return island;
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

  function renderLocationPanel(type, item) {
    const isWork = type === 'work';
    const isClient = type === 'client';
    const isLead = type === 'lead';
    const isVisit = type === 'event' && item.kind === 'Visita de obra';
    if (!isWork && !isClient && !isLead && !isVisit) return '';
    const relatedWork = isWork ? item : (isClient || isLead) ? null : app.data.works.find(work => work.id === item.workId);
    const clientId = isClient ? item.id : item.clientId || (relatedWork && relatedWork.clientId) || '';
    const client = isLead ? item : app.data.clients.find(record => record.id === clientId);
    const address = siteAddress(item, relatedWork, client);
    const island = siteIsland(item, relatedWork, client);
    const coords = siteCoordinates(item) || siteCoordinates(relatedWork) || siteCoordinates(client);
    const mapRecord = coords ? { latitude: coords[0], longitude: coords[1] } : null;
    const destination = address || (island ? 'Centro de ' + island : 'Canarias');
    const message = isVisit
      ? 'Hola ' + (client && (client.name || client.company) || 'buenos días') + ', te confirmo la visita ' + (item.title ? '«' + item.title + '» ' : '') + 'para ' + app.dateFmt(item.date) + (item.time ? ' a las ' + item.time : '') + (address ? ' en ' + address : '') + '. · ' + (app.data.company.name || 'Tu empresa')
      : isLead ? 'Hola ' + (item.name || item.company || 'buenos días') + ', te escribo de ' + (app.data.company.name || 'nuestra empresa') + ' para coordinar una visita' + (address ? ' en ' + address : '') + '. ¿Qué día te viene bien?' : app.clientArrivalMessage(client, relatedWork || (isWork ? item : null), address);
    const directionsLabel = isClient ? 'Ir a la dirección' : '↗ Cómo llegar';
    const notifyLabel = isVisit ? 'Confirmar visita' : isClient ? 'Avisar al cliente' : isLead ? 'Contactar por WhatsApp' : 'Avisar que voy';
    const whatsappLink = client && app.whatsappUrl(client.phone, message);
    const activityType = isVisit ? (relatedWork ? 'work' : 'client') : type;
    const activityId = isVisit ? (relatedWork ? relatedWork.id : clientId) : item.id;
    const logNotice = whatsappLink && activityId
      ? '<button type="button" class="btn btn-sm" data-action="log-whatsapp-notice" data-type="' + app.esc(activityType) + '" data-id="' + app.esc(activityId) + '" data-message="' + app.esc(message) + '">Marcar WhatsApp como enviado</button>' : '';
    const editAddress = '<button type="button" class="btn btn-sm" data-action="edit-location" data-type="' + app.esc(type) + '" data-id="' + app.esc(item.id) + '">' + (item.address ? 'Cambiar dirección' : 'Añadir dirección') + '</button>';
    const mapActions = '<div class="location-actions">' + editAddress + (address || coords ? '<a class="btn btn-primary btn-sm" href="' + app.esc(directionsUrl(mapRecord, address, island)) + '" target="_blank" rel="noopener">' + directionsLabel + '</a>' : '<span class="muted small">Añade la dirección o las coordenadas para abrir una ruta.</span>') + '<a class="btn btn-sm" href="' + app.esc(grafcanViewerUrl(mapRecord, island)) + '" target="_blank" rel="noopener">Abrir GRAFCAN ↗</a>' + (client && client.phone ? '<a class="btn btn-sm" href="tel:' + app.esc(client.phone.replace(/[^\d+]/g, '')) + '">Llamar</a>' : '') + (whatsappLink ? '<a class="btn btn-sm" href="' + app.esc(whatsappLink) + '" target="_blank" rel="noopener">' + app.esc(isLead ? notifyLabel : notifyLabel + ' por WhatsApp') + '</a>' : '') + logNotice + (client && client.email ? '<a class="btn btn-sm" href="mailto:' + app.esc(client.email) + '?subject=' + encodeURIComponent(isVisit ? 'Visita · ' + (item.title || destination) : isLead ? 'Coordinar visita · ' + (item.company || item.name || destination) : 'Llegada · ' + (item.name || destination)) + '&body=' + encodeURIComponent(message) + '">Correo</a>' : '') + '</div>';
    const locationText = [address, island, coords ? coords[0].toFixed(6) + ', ' + coords[1].toFixed(6) : ''].filter(Boolean).join(' · ');
    const note = coords ? 'Punto guardado en la ficha.' : island ? 'Mapa centrado en ' + island + '. Guarda las coordenadas para fijar el punto exacto.' : 'Completa la dirección o la isla para localizar el sitio.';
    const editContact = isWork && client
      ? '<button type="button" class="btn btn-sm" data-action="edit-work-contact" data-id="' + app.esc(client.id) + '" data-work-id="' + app.esc(item.id) + '">Editar datos del cliente</button>' : '';
    const mapEmbed = window.AndroidBridge
      ? '<p class="location-map-note">En Android, abre GRAFCAN con el botón superior para mantener protegidos los datos de la aplicación.</p>'
      : '<iframe class="grafcan-frame" src="' + app.esc(grafcanViewerUrl(mapRecord, island)) + '" title="Mapa de GRAFCAN · ' + app.esc(destination) + '" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>';
    return '<section class="location-panel"><div class="location-panel-head"><div><p class="eyebrow">UBICACIÓN Y CONTACTO</p><h3>' + app.esc(destination) + '</h3><p>' + app.esc(locationText || note) + '</p></div>' + (client ? '<span class="badge">' + app.esc(client.company || client.name || 'Cliente') + '</span>' : '') + '</div>' + mapActions + (editContact ? '<div class="location-actions">' + editContact + '</div>' : '') + mapEmbed + '<p class="location-note">' + app.esc(note) + ' Los enlaces de ruta y aviso se abren en la aplicación correspondiente; el WhatsApp queda preparado para que lo revises y lo envíes.' + '</p></section>';
  }

  function renderSolarStudyPanel(work, workId) {
    const study = work.solarStudy || {};
    const result = study.result || null;
    const config = study.config || (result && result.config) || {};
    const client = app.data.clients.find(row => row.id === work.clientId);
    const island = siteIsland(work, null, client);
    const savedAt = result && result.generatedAt ? app.dateFmt(result.generatedAt) : '';
    const configPending = result && config.updatedAt && result.generatedAt && config.updatedAt > result.generatedAt;
    const months = result && Array.isArray(result.monthly) ? result.monthly : [];
    const maxMonth = Math.max(1, ...months.map(month => app.num(month.energyKwh)));
    const chart = months.map(month => {
      const height = Math.max(6, Math.min(100, Math.round(app.num(month.energyKwh) / maxMonth * 100)));
      return '<div class="solar-month"><div class="solar-bar-track"><i style="height:' + height + '%"></i></div><strong>' + app.esc(app.solarNumber(month.energyKwh)) + '</strong><small>' + app.esc(app.monthName(month.month)) + '</small></div>';
    }).join('');
    const resultBody = result ? '<div class="solar-stats"><div class="solar-stat solar-stat-primary"><span>Producción anual estimada</span><strong>' + app.esc(app.solarNumber(result.annualKwh)) + ' <small>kWh/año</small></strong></div><div class="solar-stat"><span>Rendimiento específico</span><strong>' + app.esc(app.solarNumber(result.specificYield)) + ' <small>kWh/kWp</small></strong></div><div class="solar-stat"><span>Radiación en los módulos</span><strong>' + app.esc(app.solarNumber(result.annualIrradiation)) + ' <small>kWh/m²/año</small></strong></div></div><div class="solar-chart-head"><strong>Producción media por mes</strong><span>Guardado ' + app.esc(savedAt) + '</span></div><div class="solar-chart" aria-label="Producción solar media mensual en kWh">' + chart + '</div><div class="solar-result-meta"><span>' + app.esc(app.solarNumber(result.config && result.config.peakPower)) + ' kWp instalados</span><span>Inclinación ' + app.esc(app.solarNumber(result.config && result.config.tilt)) + '°</span><span>Orientación ' + app.esc(app.solarNumber(result.config && result.config.azimuth)) + '°</span><span>Datos ' + app.esc(result.radiationDatabase || 'PVGIS') + '</span></div>' + (configPending ? '<p class="solar-pending-note">Has cambiado la configuración. El gráfico sigue mostrando el último resultado importado; vuelve a calcular e importa el nuevo archivo para actualizarlo.</p>' : '') : '<div class="solar-empty"><strong>Estudio solar aún sin calcular</strong><p>Configura potencia, orientación y ubicación para obtener la producción mensual estimada de esta obra.</p></div>';
    const actions = '<div class="solar-actions"><button type="button" class="btn btn-primary btn-sm" data-action="solar-config" data-id="' + app.esc(workId) + '">' + (config ? 'Editar parámetros' : 'Preparar estudio solar') + '</button>' + (siteCoordinates(config) ? '<button type="button" class="btn btn-sm" data-action="solar-download" data-id="' + app.esc(workId) + '">Descargar resultado PVGIS</button>' : '') + '<label class="btn btn-sm solar-import-label">Importar resultado JSON<input class="solar-import-input" type="file" accept=".json,application/json" data-solar-import data-work-id="' + app.esc(workId) + '"></label></div>';
    const coordinates = siteCoordinates(result || config);
    const location = coordinates ? coordinates[0].toFixed(5) + ', ' + coordinates[1].toFixed(5) : (work.address || (client && client.address) || island || 'Ubicación por definir');
    return '<section class="solar-study-panel"><div class="solar-panel-head"><div><p class="eyebrow">ENERGÍA · ANÁLISIS DE PROYECTO</p><h3>Estudio solar de la obra</h3><p>Producción estimada por ubicación con la base de radiación PVGIS 5.3 de la Comisión Europea.</p></div><span class="badge">PVGIS 5.3</span></div><div class="solar-location-line"><span>⌖</span><span>' + app.esc(location) + '</span><span>' + app.esc(island) + '</span></div>' + resultBody + actions + '<p class="solar-source-note">El estudio usa la potencia, orientación, inclinación y pérdidas indicadas. La producción es una estimación del sistema y no sustituye la comprobación técnica de sombras ni el perfil de consumo.</p></section>';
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
      const macroregion = app.normalizeSearchText(props.macroregion || '');
      const region = app.normalizeSearchText(props.region || props.county || '');
      const inCanaryBounds = Number.isFinite(latitude) && Number.isFinite(longitude) && latitude >= 26.5 && latitude <= 30.2 && longitude >= -18.7 && longitude <= -12.0;
      const hasCanaryRegion = macroregion.includes('canarias') || inCanaryBounds;
      if (!inCanaryBounds || !hasCanaryRegion || (province && region && !region.includes(province) && !app.normalizeSearchText(props.label || '').includes(app.normalizeSearchText(island)))) return null;
      if (center && Math.hypot((latitude - center[0]) * 111, (longitude - center[1]) * 102) > ({ 'Gran Canaria': 75, Tenerife: 80, Lanzarote: 45, Fuerteventura: 75, 'La Palma': 45, 'La Gomera': 35, 'El Hierro': 25, 'La Graciosa': 15 }[island] || 100)) return null;
      const confidence = Number(props.confidence) || 0;
      const accuracy = app.normalizeSearchText(props.accuracy || '');
      const matchType = app.normalizeSearchText(props.match_type || '');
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
      const region = app.normalizeSearchText(row.comunidadAutonoma || row.autonomousCommunity || row.ccaa || '');
      const knownCanary = row.comunidadAutonomaCode === '05' || region.includes('canarias');
      if (region && !region.includes('canarias')) return false;
      if (province && row.province && app.normalizeSearchText(row.province) !== app.normalizeSearchText(province)) return false;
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

    const pointCandidate = canaryCandidates.find(({ row }) => coordinatesFromGeocoder(row) && ['poblacion', 'municipio', 'entidadpoblacion', 'toponimo', 'poi', 'codigopostal'].includes(app.normalizeSearchText(row.type || '').replace(/\s/g, '')));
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
        return coords && coords[0] >= 26.5 && coords[0] <= 30.2 && coords[1] >= -18.7 && coords[1] <= -12.0 && (!province || !row.province || app.normalizeSearchText(row.province) === app.normalizeSearchText(province));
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
    const work = app.data.works.find(row => row.id === workId);
    if (!work) return app.toast('No se encontró la obra para preparar el estudio solar.', 'bad');
    const client = app.data.clients.find(row => row.id === work.clientId);
    const saved = work.solarStudy && work.solarStudy.config || {};
    const site = solarWorkLocation(work, client);
    const savedCoords = siteCoordinates(saved);
    const savedAddressMatches = !!saved.locationAddress && app.normalizeSearchText(saved.locationAddress) === app.normalizeSearchText(site.address);
    const keepSaved = savedCoords && ((saved.locationSource === 'manual' && (!saved.locationAddress || savedAddressMatches)) || savedAddressMatches || (!site.address && !site.coords));
    const coords = (keepSaved && savedCoords) || site.coords || (!site.address && savedCoords) || [];
    const manualCoords = savedCoords && ((saved.locationSource === 'manual' && (!saved.locationAddress || savedAddressMatches)) || (!site.coords && !site.address));
    const latitude = manualCoords ? savedCoords[0] : '';
    const longitude = manualCoords ? savedCoords[1] : '';
    const mapRecord = coords.length ? { latitude: coords[0], longitude: coords[1] } : null;
    const mapLink = '<a class="text-link" href="' + app.esc(grafcanViewerUrl(mapRecord, site.island)) + '" target="_blank" rel="noopener">Abrir GRAFCAN para revisar la ubicación ↗</a>';
    const approximateLocation = savedCoords && (savedAddressMatches || !site.address) && /approx|automatic/.test(saved.locationSource || '');
    const locationMessage = coords.length
      ? '<div class="solar-autolocation"><strong>' + (approximateLocation ? 'Ubicación aproximada detectada' : 'Ubicación tomada de la ficha') + '</strong><span>' + app.esc(site.address || site.island || saved.locationAddress || 'Coordenadas guardadas') + '</span>' + (approximateLocation ? '<small>' + app.esc(saved.locationQuality || 'Coincidencia aproximada del callejero') + '. Revisa el punto en GRAFCAN antes de usar la producción en el presupuesto.</small>' : '') + '</div>'
      : '<div class="solar-autolocation"><strong>Buscaré la ubicación desde la dirección guardada</strong><span>' + app.esc(site.address || site.island || 'Añade una dirección completa a la obra o al cliente') + (site.island ? ' · ' + app.esc(site.island) : '') + '</span><small>Se consultan CartoCiudad y el geocodificador del Gobierno de Canarias. Si no se localiza, la app te avisará; no asignará coordenadas inventadas. Puedes dejar las coordenadas vacías.</small></div>';
    const modal = '<div class="modal-backdrop" data-action="backdrop"><section class="modal solar-config-modal" role="dialog" aria-modal="true" aria-labelledby="solar-config-title"><div class="modal-head"><h2 id="solar-config-title">Configurar estudio PVGIS</h2><button type="button" class="close-btn" data-action="close-modal" aria-label="Cerrar">×</button></div><form id="solar-config-form" data-work-id="' + app.esc(workId) + '"><div class="modal-body"><p class="modal-note">' + app.esc(work.name) + ' · ' + app.esc(site.address || site.island || 'Ubicación por definir') + '</p>' + locationMessage + mapLink + '<details class="solar-manual-location"><summary>Ajustar el punto del tejado manualmente (opcional)</summary><p class="hint">Normalmente basta con la dirección. Usa estas coordenadas solo si quieres desplazar el punto hasta el tejado.</p><div class="fields solar-config-fields"><div class="field"><label for="solar-latitude">Latitud</label><input id="solar-latitude" name="latitude" type="number" step="0.000001" min="-90" max="90" value="' + app.esc(latitude) + '"></div><div class="field"><label for="solar-longitude">Longitud</label><input id="solar-longitude" name="longitude" type="number" step="0.000001" min="-180" max="180" value="' + app.esc(longitude) + '"></div></div></details><div class="fields solar-config-fields"><div class="field"><label for="solar-power">Potencia pico (kWp)</label><input id="solar-power" name="peakPower" type="number" min="0.1" max="1000" step="0.1" value="' + app.esc(saved.peakPower == null ? '5' : saved.peakPower) + '" required></div><div class="field"><label for="solar-loss">Pérdidas del sistema (%)</label><input id="solar-loss" name="loss" type="number" min="0" max="99" step="0.1" value="' + app.esc(saved.loss == null ? '14' : saved.loss) + '" required></div><div class="field"><label for="solar-tilt">Inclinación del panel (°)</label><input id="solar-tilt" name="tilt" type="number" min="0" max="90" step="1" value="' + app.esc(saved.tilt == null ? '15' : saved.tilt) + '" required></div><div class="field"><label for="solar-azimuth">Orientación (°)</label><input id="solar-azimuth" name="azimuth" type="number" min="-180" max="180" step="1" value="' + app.esc(saved.azimuth == null ? '0' : saved.azimuth) + '" required><span class="hint">0° sur · 90° oeste · −90° este</span></div><div class="field full"><label for="solar-mounting">Montaje</label><select id="solar-mounting" name="mounting"><option value="building"' + (saved.mounting !== 'free' ? ' selected' : '') + '>Sobre tejado / integrado en edificio</option><option value="free"' + (saved.mounting === 'free' ? ' selected' : '') + '>Estructura independiente</option></select></div></div><div class="solar-download-steps"><strong>Cómo guardar el resultado real</strong><ol><li>Guarda la configuración y abre PVGIS.</li><li>PVGIS descargará su resultado como archivo JSON.</li><li>Vuelve a esta obra y pulsa «Importar resultado JSON».</li></ol><p>El archivo queda guardado en la ficha y se sincroniza entre tus dispositivos.</p></div></div><div class="modal-foot"><span></span><div><button type="button" class="btn" data-action="close-modal">Cancelar</button><button type="submit" class="btn btn-primary">Guardar y calcular con PVGIS</button></div></div></form></section></div>';
    app.$('#modal-root').innerHTML = modal;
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
    const work = app.data.works.find(row => row.id === workId);
    if (!work) return app.toast('No se encontró la obra donde guardar el estudio.', 'bad');
    const values = Object.fromEntries(new FormData(form).entries());
    const client = app.data.clients.find(row => row.id === work.clientId);
    const site = solarWorkLocation(work, client);
    const latitudeInput = String(values.latitude || '').trim();
    const longitudeInput = String(values.longitude || '').trim();
    if (!!latitudeInput !== !!longitudeInput) return app.toast('Para fijar el punto manualmente, introduce latitud y longitud.', 'bad');
    let coords = latitudeInput && longitudeInput ? [app.num(latitudeInput), app.num(longitudeInput)] : site.coords;
    let locationSource = latitudeInput && longitudeInput ? 'manual' : 'linked';
    let locationLabel = site.address;
    let locationQuality = site.coords ? 'coordenadas guardadas en la ficha' : '';
    if (!coords) {
      const submit = app.$('[type="submit"]', form);
      if (submit) { submit.disabled = true; submit.textContent = 'Buscando dirección…'; }
      try {
        const located = await geocodeCanaryAddress(site.address, site.island);
        coords = located.coords;
        locationLabel = located.label || site.address || site.island || '';
        locationSource = located.source || 'address';
        locationQuality = located.quality || '';
      } catch (error) {
        if (submit) { submit.disabled = false; submit.textContent = 'Guardar y calcular con PVGIS'; }
        app.toast((error && error.message ? error.message + ' ' : '') + 'No se han guardado coordenadas. Puedes corregir la dirección o ajustar el punto manualmente si lo prefieres.', 'bad');
        return;
      }
      if (submit) { submit.disabled = false; submit.textContent = 'Guardar y calcular con PVGIS'; }
    }
    const config = { latitude: app.num(coords[0]), longitude: app.num(coords[1]), locationAddress: locationLabel || site.address || site.island || 'Canarias', locationSource, locationQuality, peakPower: app.num(values.peakPower), loss: app.num(values.loss), tilt: app.num(values.tilt), azimuth: app.num(values.azimuth), mounting: values.mounting === 'free' ? 'free' : 'building', updatedAt: app.nowIso() };
    if (!Number.isFinite(config.latitude) || Math.abs(config.latitude) > 90 || !Number.isFinite(config.longitude) || Math.abs(config.longitude) > 180 || config.peakPower <= 0 || config.loss < 0 || config.loss >= 100 || config.tilt < 0 || config.tilt > 90 || config.azimuth < -180 || config.azimuth > 180) return app.toast('Revisa las coordenadas y los parámetros del sistema.', 'bad');
    const study = Object.assign({}, work.solarStudy || {}, { config });
    if (!app.commitChange(() => {
      work.solarStudy = study;
      if (!/^automatic|approx/.test(locationSource)) {
        if (work.latitude == null || work.latitude === '') work.latitude = config.latitude;
        if (work.longitude == null || work.longitude === '') work.longitude = config.longitude;
      }
      if (!work.address && site.address) work.address = site.address;
      if (!work.island && site.island) work.island = site.island;
      work.updatedAt = app.nowIso();
    })) return;
    app.$('#modal-root').innerHTML = '';
    app.renderDetail('work', workId);
    openPVGISDownload(config);
    app.toast((/^automatic|approx/.test(locationSource) ? 'Ubicación automática aproximada guardada (' + locationQuality + '). ' : 'Ubicación guardada. ') + 'Se abre PVGIS; después importa el JSON desde esta obra.', 'good');
  }

  function downloadSolarResult(workId) {
    const work = app.data.works.find(row => row.id === workId);
    const config = work && work.solarStudy && work.solarStudy.config;
    if (!config) return app.toast('Primero configura el estudio solar de esta obra.', 'bad');
    openPVGISDownload(config);
    app.toast('Se ha abierto la descarga oficial de PVGIS. Después importa el archivo JSON en esta obra.', 'good');
  }

  function importSolarResult(file, workId) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return app.toast('El resultado supera el tamaño permitido para un informe PVGIS.', 'bad');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const source = JSON.parse(String(reader.result || '{}'));
        const totals = source.outputs && source.outputs.totals && source.outputs.totals.fixed;
        const rows = source.outputs && source.outputs.monthly && source.outputs.monthly.fixed;
        const location = source.inputs && source.inputs.location;
        const module = source.inputs && source.inputs.pv_module;
        const fixed = source.inputs && source.inputs.mounting_system && source.inputs.mounting_system.fixed;
        const work = app.data.works.find(row => row.id === workId);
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
        if (current && (Math.abs(app.num(current.latitude) - latitude) > 0.001 || Math.abs(app.num(current.longitude) - longitude) > 0.001 || Math.abs(app.num(current.peakPower) - peakPower) > 0.05 || Math.abs(app.num(current.loss) - sourceLoss) > 0.1 || Math.abs(app.num(current.tilt) - sourceTilt) > 1 || Math.abs(app.num(current.azimuth) - sourceAzimuth) > 1 || (current.mounting || 'building') !== sourceMounting)) throw new Error('El archivo no coincide con los parámetros guardados en esta obra. Descárgalo de nuevo desde aquí y luego impórtalo.');
        const config = { latitude, longitude, peakPower, loss: sourceLoss, tilt: sourceTilt, azimuth: sourceAzimuth, mounting: sourceMounting, updatedAt: app.nowIso() };
        const monthly = rows.map(row => ({ month: Number(row.month), energyKwh: Number(row.E_m), irradiationKwhM2: Number(row['H(i)_m']) })).filter(row => Number.isInteger(row.month) && Number.isFinite(row.energyKwh) && Number.isFinite(row.irradiationKwhM2)).sort((a, b) => a.month - b.month);
        if (monthly.length !== 12 || monthly.some((row, index) => row.month !== index + 1)) throw new Error('El informe no incluye los doce valores mensuales de producción.');
        const radiationDatabase = source.inputs.meteo_data && source.inputs.meteo_data.radiation_db || 'PVGIS';
        const result = { latitude, longitude, elevation: Number(location.elevation) || null, annualKwh, specificYield: annualKwh / peakPower, annualIrradiation: Number(totals['H(i)_y']) || 0, annualDeviation: Number(totals.SD_y) || 0, radiationDatabase: String(radiationDatabase), config, monthly, generatedAt: app.nowIso() };
        if (!app.commitChange(() => { work.solarStudy = Object.assign({}, work.solarStudy || {}, { config, result }); work.updatedAt = app.nowIso(); })) return;
        app.renderDetail('work', workId);
        app.toast('Estudio PVGIS guardado en la obra con los doce meses de producción.', 'good');
      } catch (error) {
        app.toast(error && error.message ? error.message : 'No se pudo leer el informe PVGIS. Selecciona el JSON descargado desde esta obra.', 'bad');
      }
    };
    reader.onerror = () => app.toast('No se pudo leer el archivo seleccionado.', 'bad');
    reader.readAsText(file);
  }

  async function pickFormLocation(button, useGps) {
    const form = button.form;
    const container = button.closest('.address-picker');
    if (!form || !container) return;
    const address = form.elements.namedItem('address');
    const latitude = form.elements.namedItem('latitude');
    const longitude = form.elements.namedItem('longitude');
    const island = form.elements.namedItem('island');
    const status = app.$('[data-address-status]', container);
    const resultButton = app.$('[data-address-result]', container);
    const map = app.$('[data-address-map]', container);
    const initialAddress = address.value;
    const initialIsland = island?.value || '';
    const initialPoint = [latitude.value, longitude.value];
    const search = initialAddress.trim();
    if (!useGps && !search) {
      status.textContent = 'Escribe la calle, el número y el municipio para buscar.';
      address.focus();
      return;
    }
    const actions = app.$$('button[data-action]', container);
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

  function handleUbicacionesAction(action, target) {
    if (action === 'edit-location') {
      app.openForm(target.dataset.type, target.dataset.id);
      app.$('#f-address')?.focus();
      return true;
    }
    if (action === 'lookup-address' || action === 'use-current-location') {
      void pickFormLocation(target, action === 'use-current-location');
      return true;
    }
    if (action === 'solar-config') { openSolarConfig(target.dataset.id); return true; }
    if (action === 'solar-download') { downloadSolarResult(target.dataset.id); return true; }
    return false;
  }

  return {
    handleUbicacionesAction,
    CANARY_ISLANDS,
    directionsUrl,
    grafcanViewerUrl,
    importSolarResult,
    renderLocationPanel,
    renderSolarStudyPanel,
    saveSolarConfiguration,
    siteAddress,
    siteCoordinates,
    siteIsland
  };
};
