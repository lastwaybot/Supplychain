import Papa from "papaparse";

export async function parseCsv(file) {
  const text = await file.text();
  if (!text.trim()) {
    throw new Error("The CSV file is empty. Please upload a file containing supply chain records.");
  }
  const { data: rawRows, errors } = Papa.parse(text, { header: true, skipEmptyLines: "greedy" });
  if (errors.some((error) => error.code === "MissingQuotes")) {
    throw new Error("The CSV contains an unclosed quoted value. Check the file and try again.");
  }
  return {
    rawRows,
    detectedFormat: "CSV",
    rawLineCount: text.split(/\r\n|[\r\n]/).filter((line) => line.trim()).length,
  };
}
