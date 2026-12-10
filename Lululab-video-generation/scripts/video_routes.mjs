export function normalizeRouteResolution(model, resolution) {
  const normalized = String(resolution ?? '').trim().toLowerCase();
  if (model === 'minimax-h3') {
    if (normalized === '720p') return '768p';
    if (normalized === '1440p') return '2k';
  }
  return normalized;
}

export async function fetchVideoRoutes(baseUrl, {
  model, resolution, hasVideoRef = false, fetchImpl = globalThis.fetch, timeoutMs = 15000,
}) {
  try {
    const address = new URL('/models/video/routes', baseUrl);
    address.search = new URLSearchParams({
      model, resolution: normalizeRouteResolution(model, resolution), hasVideoRef: String(hasVideoRef),
    });
    const response = await fetchImpl(address, {
      method: 'GET', headers: { Accept: 'application/json' },
      redirect: 'error', signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return [];
    const routes = await response.json();
    return Array.isArray(routes) ? routes : [];
  } catch {
    return [];
  }
}

export function isRouteAvailable(route) {
  return Boolean(route?.available) && route.health !== 'circuit_open' && route.health !== 'margin_paused'
    && !route.incompatibleReasonZh && !route.incompatibleReasonEn;
}

const price = route => Math.round(Number(route.fixedCredits) * 100);
const successRate = route => {
  const rate = Number(route.successRate ?? 0);
  return rate <= 1 ? rate * 100 : rate;
};

export function sortRoutesByPrice(routes) {
  return [...routes].sort((a, b) => price(a) - price(b) || successRate(b) - successRate(a));
}

export function selectDefaultRoutes(routes, maxRoutes = 3) {
  if (maxRoutes <= 0) return [];
  const ids = new Set();
  const available = sortRoutesByPrice(routes.filter(isRouteAvailable)).filter(route => {
    if (ids.has(route.id)) return false;
    ids.add(route.id);
    return true;
  });
  if (available.length <= maxRoutes) return available;
  const cheapest = available.slice(0, maxRoutes - 1);
  const official = available.find(route => route.lineCode === 'official');
  return official && !cheapest.includes(official) ? [...cheapest, official] : available.slice(0, maxRoutes);
}

export function resolveRouteSelection(routes, explicitRouteConfig) {
  if (explicitRouteConfig !== undefined) {
    if (explicitRouteConfig === null) {
      return { routeConfig: undefined, selectedRoutes: [], mode: 'official_only' };
    }
    const ids = typeof explicitRouteConfig === 'object' && !Array.isArray(explicitRouteConfig)
      ? explicitRouteConfig.routeIds : undefined;
    if (Array.isArray(ids) && ids.length === 0) {
      return { routeConfig: undefined, selectedRoutes: [], mode: 'official_only' };
    }
    if (!Array.isArray(ids) || ids.length > 3 ||
        ids.some(id => typeof id !== 'string' || id.trim().length < 1 || id.trim().length > 128)) {
      throw Error('Selected video routes are invalid.');
    }
    const routeIds = [...new Set(ids.map(id => id.trim()))];
    const matched = routeIds.map(id => routes.find(route => route?.id === id)).filter(Boolean);
    return { routeConfig: { routeIds }, selectedRoutes: sortRoutesByPrice(matched), mode: 'explicit' };
  }
  const selectedRoutes = selectDefaultRoutes(routes);
  if (!selectedRoutes.length) return { routeConfig: undefined, selectedRoutes, mode: 'fallback_official' };
  return { routeConfig: { routeIds: selectedRoutes.map(route => route.id) }, selectedRoutes, mode: 'auto' };
}

export function buildRouteSummary(routes, selection, { duration = null, count = 1 } = {}) {
  const selectedRouteIds = selection.routeConfig?.routeIds ?? [];
  const selectedRoutes = sortRoutesByPrice(selection.selectedRoutes);
  const order = new Map(selectedRoutes.map((route, index) => [route.id, index + 1]));
  const summarize = route => ({
    id: route.id, labelZh: route.labelZh, labelEn: route.labelEn, lineCode: route.lineCode,
    variantCode: route.variantCode, fixedCredits: route.fixedCredits, billingUnit: route.billingUnit,
    savingsPercent: route.savingsPercent, successRate: route.successRate, health: route.health,
    available: isRouteAvailable(route), selected: selectedRouteIds.includes(route.id),
    tryOrder: order.get(route.id) ?? null,
  });
  return {
    selectionMode: selection.mode,
    selectedRouteIds,
    officialCreditsPerUnit: routes.find(route => route?.lineCode === 'official')?.fixedCredits,
    availableRoutes: sortRoutesByPrice(routes.filter(Boolean)).map(summarize),
    selectedRoutes: selectedRoutes.map(summarize),
    estimatedMinPerUnit: selectedRoutes[0]?.fixedCredits,
    estimatedMaxPerUnit: selectedRoutes.at(-1)?.fixedCredits,
    duration,
    count,
    settlementNote: '按所选线路从低到高依次尝试（最多 3 条），失败线路 0 扣费并自动切换下一条；提交前按所选线路最高单价预冻结积分，最终按实际成功线路结算并自动退回差额。',
  };
}

export async function lookupRouteSelection(baseUrl, options, routeConfig) {
  const selection = routeConfig === undefined ? null : resolveRouteSelection([], routeConfig);
  if (!options.includeSummary && selection) return selection;
  const routes = options.model ? await fetchVideoRoutes(baseUrl, options) : [];
  const resolved = resolveRouteSelection(routes, routeConfig);
  return {
    ...resolved,
    ...(options.includeSummary ? { routeSummary: buildRouteSummary(routes, resolved, options) } : {}),
  };
}
