type WorkersAiRate = {
  inputNeuronsPerMillionTokens: number;
  outputNeuronsPerMillionTokens: number;
  inputUsdPerMillionTokens: number;
  outputUsdPerMillionTokens: number;
};

export const WORKERS_AI_RATES: Readonly<Record<string, WorkersAiRate>> = {
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast": {
    inputNeuronsPerMillionTokens: 26668,
    outputNeuronsPerMillionTokens: 204805,
    inputUsdPerMillionTokens: 0.293,
    outputUsdPerMillionTokens: 2.253,
  },
  "@cf/google/gemma-4-26b-a4b-it": {
    inputNeuronsPerMillionTokens: 9091,
    outputNeuronsPerMillionTokens: 27273,
    inputUsdPerMillionTokens: 0.1,
    outputUsdPerMillionTokens: 0.3,
  },
};

export const WORKERS_AI_DAILY_NEURON_CEILING = 9000;

function workersAiRateForModel(model: string): WorkersAiRate {
  const rate = WORKERS_AI_RATES[model];
  if (!rate) throw new Error(`Unknown Workers AI model: ${model}`);
  return rate;
}

export function neuronsForUsage(input: { model: string; inputTokens: number; outputTokens: number }): number {
  const rate = workersAiRateForModel(input.model);
  return (input.inputTokens * rate.inputNeuronsPerMillionTokens + input.outputTokens * rate.outputNeuronsPerMillionTokens) / 1e6;
}

export function estimateCaseNeurons(input: { model: string; inputTokens: number; maxOutputTokens: number }): number {
  return neuronsForUsage({ model: input.model, inputTokens: input.inputTokens, outputTokens: input.maxOutputTokens });
}

export function isWithinDailyNeuronCeiling(input: { usedNeurons: number; estimatedNeurons: number }): boolean {
  return input.usedNeurons + input.estimatedNeurons <= WORKERS_AI_DAILY_NEURON_CEILING;
}

export function workersAiCostPerCaseUsd(input: { model: string; inputTokens: number; outputTokens: number }): number {
  const rate = workersAiRateForModel(input.model);
  return (input.inputTokens * rate.inputUsdPerMillionTokens + input.outputTokens * rate.outputUsdPerMillionTokens) / 1e6;
}
