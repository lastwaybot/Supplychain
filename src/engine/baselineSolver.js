export function evaluateAllocation(allocation, warehouses, stores, costMatrix, timeMatrix) {
  let totalCost = 0;
  let weightedDays = 0;
  let totalAllocated = 0;
  let activeRoutes = 0;

  for (let w = 0; w < warehouses.length; w++) {
    for (let s = 0; s < stores.length; s++) {
      const units = Math.max(0, Math.round(allocation[w]?.[s] || 0));
      if (units > 0) {
        totalAllocated += units;
        totalCost += units * costMatrix[w][s];
        weightedDays += units * timeMatrix[w][s];
        activeRoutes += 1;
      }
    }
  }

  const totalDemand = stores.reduce((sum, st) => sum + st.demand, 0);
  const avgDeliveryDays = totalAllocated > 0 ? weightedDays / totalAllocated : 0;
  const fulfillmentRate = totalDemand > 0 ? Math.min(100, (totalAllocated / totalDemand) * 100) : 0;

  return {
    totalCost: Number(totalCost.toFixed(2)),
    avgDeliveryDays: Number(avgDeliveryDays.toFixed(2)),
    fulfillmentRate: Number(fulfillmentRate.toFixed(1)),
    activeRoutes,
    totalAllocated,
    totalDemand,
  };
}

export function solveBaseline({ warehouses, stores, costMatrix, timeMatrix }) {
  const numW = warehouses.length;
  const numS = stores.length;
  const remainingSupply = warehouses.map((w) => w.supply);
  const allocation = Array.from({ length: numW }, () => Array(numS).fill(0));

  for (let s = 0; s < numS; s++) {
    let remainingDemand = stores[s].demand;
    for (let w = 0; w < numW && remainingDemand > 0; w++) {
      if (remainingSupply[w] <= 0) continue;
      const assigned = Math.min(remainingSupply[w], remainingDemand);
      allocation[w][s] = assigned;
      remainingSupply[w] -= assigned;
      remainingDemand -= assigned;
    }
  }

  const metrics = evaluateAllocation(allocation, warehouses, stores, costMatrix, timeMatrix);
  return {
    allocation,
    ...metrics,
  };
}
