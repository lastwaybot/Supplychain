import { evaluateAllocation } from "./baselineSolver.js";

const PENALTY_PER_UNIT = 10000;
const MUTATION_RATE = 0.15;
const TOURNAMENT_SIZE = 3;
const ELITE_COUNT = 2;

function cloneMatrix(matrix) {
  return matrix.map((row) => row.slice());
}

export function repairAllocation(allocation, warehouses, stores) {
  const numW = warehouses.length;
  const numS = stores.length;
  const repaired = cloneMatrix(allocation);

  // 1. Ensure non-negative integers and exact column demand conservation
  for (let s = 0; s < numS; s++) {
    let colSum = 0;
    for (let w = 0; w < numW; w++) {
      const val = Math.max(0, Math.round(repaired[w][s] || 0));
      repaired[w][s] = val;
      colSum += val;
    }
    let diff = stores[s].demand - colSum;
    if (diff > 0) {
      // Add deficit to warehouse with highest remaining slack
      while (diff > 0) {
        let bestW = 0;
        let bestSlack = -Infinity;
        for (let w = 0; w < numW; w++) {
          const rowSum = repaired[w].reduce((a, b) => a + b, 0);
          const slack = warehouses[w].supply - rowSum;
          if (slack > bestSlack) {
            bestSlack = slack;
            bestW = w;
          }
        }
        const add = bestSlack > 0 ? Math.min(diff, bestSlack) : diff;
        repaired[bestW][s] += add;
        diff -= add;
      }
    } else if (diff < 0) {
      let excess = -diff;
      for (let w = 0; w < numW && excess > 0; w++) {
        if (repaired[w][s] > 0) {
          const cut = Math.min(repaired[w][s], excess);
          repaired[w][s] -= cut;
          excess -= cut;
        }
      }
    }
  }

  // 2. Repair any warehouse capacity overflow by shifting units to warehouses with slack
  const rowSums = repaired.map((row) => row.reduce((a, b) => a + b, 0));
  for (let w = 0; w < numW; w++) {
    let overflow = rowSums[w] - warehouses[w].supply;
    if (overflow <= 0) continue;

    for (let s = 0; s < numS && overflow > 0; s++) {
      if (repaired[w][s] <= 0) continue;
      for (let targetW = 0; targetW < numW && overflow > 0 && repaired[w][s] > 0; targetW++) {
        if (targetW === w) continue;
        const slack = warehouses[targetW].supply - rowSums[targetW];
        if (slack <= 0) continue;
        const shift = Math.min(overflow, repaired[w][s], slack);
        repaired[w][s] -= shift;
        repaired[targetW][s] += shift;
        rowSums[w] -= shift;
        rowSums[targetW] += shift;
        overflow -= shift;
      }
    }
  }

  return repaired;
}

function createRandomChromosome(warehouses, stores) {
  const numW = warehouses.length;
  const numS = stores.length;
  const allocation = Array.from({ length: numW }, () => Array(numS).fill(0));

  for (let s = 0; s < numS; s++) {
    let remaining = stores[s].demand;
    const weights = warehouses.map(() => Math.random() + 0.05);
    const weightSum = weights.reduce((a, b) => a + b, 0);

    for (let w = 0; w < numW - 1; w++) {
      const share = Math.min(remaining, Math.round((weights[w] / weightSum) * stores[s].demand));
      allocation[w][s] = share;
      remaining -= share;
    }
    allocation[numW - 1][s] = Math.max(0, remaining);
  }

  return repairAllocation(allocation, warehouses, stores);
}

function computeFitness(
  allocation,
  warehouses,
  stores,
  costMatrix,
  timeMatrix,
  costWeightNorm,
  refCost,
  refDays,
) {
  const numW = warehouses.length;
  const numS = stores.length;
  let totalCost = 0;
  let weightedDays = 0;
  let totalUnits = 0;
  let penaltyUnits = 0;

  for (let w = 0; w < numW; w++) {
    let rowSum = 0;
    for (let s = 0; s < numS; s++) {
      const u = allocation[w][s];
      rowSum += u;
      if (u > 0) {
        totalCost += u * costMatrix[w][s];
        weightedDays += u * timeMatrix[w][s];
        totalUnits += u;
      }
    }
    if (rowSum > warehouses[w].supply) {
      penaltyUnits += rowSum - warehouses[w].supply;
    }
  }

  for (let s = 0; s < numS; s++) {
    let colSum = 0;
    for (let w = 0; w < numW; w++) {
      colSum += allocation[w][s];
    }
    if (colSum !== stores[s].demand) {
      penaltyUnits += Math.abs(stores[s].demand - colSum);
    }
  }

  const avgDays = totalUnits > 0 ? weightedDays / totalUnits : refDays;
  const normCost = refCost > 0 ? totalCost / refCost : totalCost;
  const normTime = refDays > 0 ? avgDays / refDays : avgDays;
  const timeWeightNorm = 1 - costWeightNorm;

  return costWeightNorm * normCost + timeWeightNorm * normTime + penaltyUnits * PENALTY_PER_UNIT;
}

function tournamentSelect(population, fitnesses) {
  let bestIdx = Math.floor(Math.random() * population.length);
  for (let i = 1; i < TOURNAMENT_SIZE; i++) {
    const idx = Math.floor(Math.random() * population.length);
    if (fitnesses[idx] < fitnesses[bestIdx]) {
      bestIdx = idx;
    }
  }
  return population[bestIdx];
}

function crossoverColumns(parentA, parentB, warehouses, stores) {
  const numW = warehouses.length;
  const numS = stores.length;
  const child = Array.from({ length: numW }, () => Array(numS).fill(0));

  for (let s = 0; s < numS; s++) {
    const source = Math.random() < 0.5 ? parentA : parentB;
    for (let w = 0; w < numW; w++) {
      child[w][s] = source[w][s];
    }
  }

  return repairAllocation(child, warehouses, stores);
}

function mutateShift(chromosome, warehouses, stores) {
  if (Math.random() > MUTATION_RATE || warehouses.length < 2) {
    return chromosome;
  }
  const mutated = cloneMatrix(chromosome);
  const s = Math.floor(Math.random() * stores.length);
  const activeWarehouses = [];
  for (let w = 0; w < warehouses.length; w++) {
    if (mutated[w][s] > 0) activeWarehouses.push(w);
  }
  if (activeWarehouses.length === 0) return mutated;

  const fromW = activeWarehouses[Math.floor(Math.random() * activeWarehouses.length)];
  let toW = Math.floor(Math.random() * warehouses.length);
  if (toW === fromW) toW = (fromW + 1) % warehouses.length;

  const shiftAmount = Math.max(1, Math.round(mutated[fromW][s] * (0.25 + Math.random() * 0.75)));
  mutated[fromW][s] -= shiftAmount;
  mutated[toW][s] += shiftAmount;

  return repairAllocation(mutated, warehouses, stores);
}

function* optimizeGenerations({
  warehouses,
  stores,
  costMatrix,
  timeMatrix,
  baseline,
  costWeight = 60,
  generations = 120,
  populationSize = 80,
}) {
  const costWeightNorm = Math.min(1, Math.max(0, costWeight / 100));
  const refCost = Math.max(1, baseline?.totalCost || 1);
  const refDays = Math.max(0.1, baseline?.avgDeliveryDays || 1);

  let population = Array.from({ length: populationSize }, () =>
    createRandomChromosome(warehouses, stores),
  );
  if (baseline?.allocation) {
    population[0] = repairAllocation(baseline.allocation, warehouses, stores);
  }

  const convergenceHistory = [];
  let bestChromosome = population[0];
  let bestFitness = Infinity;

  for (let gen = 1; gen <= generations; gen++) {
    const fitnesses = population.map((chrom) =>
      computeFitness(
        chrom,
        warehouses,
        stores,
        costMatrix,
        timeMatrix,
        costWeightNorm,
        refCost,
        refDays,
      ),
    );

    const rankedIndices = fitnesses.map((fit, idx) => ({ fit, idx })).sort((a, b) => a.fit - b.fit);

    if (rankedIndices[0].fit < bestFitness) {
      bestFitness = rankedIndices[0].fit;
      bestChromosome = cloneMatrix(population[rankedIndices[0].idx]);
    }

    const genMetrics = evaluateAllocation(
      bestChromosome,
      warehouses,
      stores,
      costMatrix,
      timeMatrix,
    );
    convergenceHistory.push({
      generation: gen,
      bestFitness: Number(bestFitness.toFixed(4)),
      totalCost: genMetrics.totalCost,
      avgDeliveryDays: genMetrics.avgDeliveryDays,
    });

    const nextPopulation = [];
    for (let e = 0; e < Math.min(ELITE_COUNT, populationSize); e++) {
      nextPopulation.push(cloneMatrix(population[rankedIndices[e].idx]));
    }

    while (nextPopulation.length < populationSize) {
      const parentA = tournamentSelect(population, fitnesses);
      const parentB = tournamentSelect(population, fitnesses);
      let child = crossoverColumns(parentA, parentB, warehouses, stores);
      child = mutateShift(child, warehouses, stores);
      nextPopulation.push(child);
    }

    population = nextPopulation;
    yield convergenceHistory[gen - 1];
  }

  const finalMetrics = evaluateAllocation(
    bestChromosome,
    warehouses,
    stores,
    costMatrix,
    timeMatrix,
  );
  const costSavedPct =
    baseline && baseline.totalCost > 0
      ? Number(
          (((baseline.totalCost - finalMetrics.totalCost) / baseline.totalCost) * 100).toFixed(1),
        )
      : 0;
  const timeSavedPct =
    baseline && baseline.avgDeliveryDays > 0
      ? Number(
          (
            ((baseline.avgDeliveryDays - finalMetrics.avgDeliveryDays) / baseline.avgDeliveryDays) *
            100
          ).toFixed(1),
        )
      : 0;

  const dispatchPlan = [];
  for (let w = 0; w < warehouses.length; w++) {
    for (let s = 0; s < stores.length; s++) {
      const units = bestChromosome[w][s];
      if (units > 0) {
        const unitCost = costMatrix[w][s];
        dispatchPlan.push({
          warehouse: warehouses[w].name,
          store: stores[s].name,
          units,
          unitCost,
          totalCost: Number((units * unitCost).toFixed(2)),
          deliveryDays: timeMatrix[w][s],
        });
      }
    }
  }
  dispatchPlan.sort((a, b) => b.units - a.units);

  return {
    bestAllocation: bestChromosome,
    dispatchPlan,
    metrics: {
      ...finalMetrics,
      costSavedPct,
      timeSavedPct,
    },
    convergenceHistory,
  };
}

export function runGeneticOptimization(options) {
  const search = optimizeGenerations(options);
  let step = search.next();
  while (!step.done) step = search.next();
  return step.value;
}

// Yield to the browser between completed batches so the progress view can paint.
export async function runGeneticOptimizationLive(options, onProgress, signal) {
  const search = optimizeGenerations(options);
  const total = options.generations ?? 120;
  const batchSize = Math.max(1, Math.ceil(total / 40));
  let batchStart = performance.now();
  let completed = [];
  while (true) {
    signal?.throwIfAborted();
    const step = search.next();
    if (step.done) return step.value;
    completed.push({ ...step.value });
    const { generation } = step.value;
    const elapsed = performance.now() - batchStart;
    const boundary = generation % batchSize === 0;
    const last = generation === total;
    if (!boundary && !last && elapsed < 24) continue;
    onProgress?.({ ...step.value }, completed);
    completed = [];
    signal?.throwIfAborted();
    if (!last) {
      const pause = boundary ? Math.max(0, 80 - elapsed) : 0;
      await new Promise((resolve) => setTimeout(resolve, pause));
      batchStart = performance.now();
    }
  }
}