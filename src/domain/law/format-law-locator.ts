export function formatLawLocator(input: { articleNumber: string; paragraphNumber: string }): string {
  const articleNumbers = input.articleNumber.split("_");
  const articleLocator = `第${articleNumbers[0]}条${articleNumbers
    .slice(1)
    .map((articleNumber) => `の${articleNumber}`)
    .join("")}`;
  return input.paragraphNumber === "1" ? articleLocator : `${articleLocator}第${input.paragraphNumber}項`;
}
