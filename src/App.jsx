import { lazy, Suspense, useRef, useState } from "react";
import Navbar from "./components/Navbar.jsx";
import FileUploadAndPreprocess from "./components/FileUploadAndPreprocess.jsx";
import ControlSidebar from "./components/ControlSidebar.jsx";
import { parseUniversalFile } from "./engine/universalFileParser.js";
import { preprocessSupplyChainData } from "./engine/dataPreprocessor.js";
import { solveBaseline } from "./engine/baselineSolver.js";
import { runGeneticOptimization } from "./engine/geneticOptimizer.js";

const DashboardView = lazy(() => import("./components/DashboardView.jsx"));

export default function App() {
  const fileRevision = useRef(0);
  const [fileName, setFileName] = useState("");
  const [preprocessed, setPreprocessed] = useState(null);
  const [baseline, setBaseline] = useState(null);
  const [optimization, setOptimization] = useState(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [error, setError] = useState("");

  const [costWeight, setCostWeight] = useState(60);
  const [generations, setGenerations] = useState(120);
  const [populationSize, setPopulationSize] = useState(80);

  const step = optimization ? 3 : preprocessed ? 2 : 1;

  const handleFileSelected = async (file) => {
    const revision = ++fileRevision.current;
    setError("");
    setIsOptimizing(false);
    setOptimization(null);
    setPreprocessed(null);
    setBaseline(null);
    setFileName(file.name);
    setIsParsing(true);

    try {
      const { rawRows, detectedFormat } = await parseUniversalFile(file);
      if (revision !== fileRevision.current) return;
      const processed = preprocessSupplyChainData(rawRows, detectedFormat);
      const baseResult = solveBaseline(processed);
      setPreprocessed(processed);
      setBaseline(baseResult);
    } catch (err) {
      if (revision !== fileRevision.current) return;
      setError(err?.message || "Failed to parse and pre-process the uploaded file.");
      setFileName("");
    } finally {
      if (revision === fileRevision.current) setIsParsing(false);
    }
  };

  const handleReset = () => {
    fileRevision.current++;
    setIsParsing(false);
    setIsOptimizing(false);
    setFileName("");
    setPreprocessed(null);
    setBaseline(null);
    setOptimization(null);
    setError("");
  };

  const handleRunOptimization = () => {
    if (!preprocessed || !baseline || isOptimizing) return;
    const revision = fileRevision.current;
    setError("");
    setIsOptimizing(true);
    setTimeout(() => {
      if (revision !== fileRevision.current) return;
      try {
        const result = runGeneticOptimization({
          ...preprocessed,
          baseline,
          costWeight,
          generations,
          populationSize,
        });
        setOptimization(result);
      } catch (err) {
        setError(err?.message || "Optimization failed unexpectedly.");
      } finally {
        setIsOptimizing(false);
      }
    }, 30);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar step={step} />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8 xl:col-span-9 space-y-6">
            <FileUploadAndPreprocess
              fileName={fileName}
              preprocessed={preprocessed}
              isParsing={isParsing}
              error={error}
              onFileSelected={handleFileSelected}
              onReset={handleReset}
            />

            {optimization && baseline && (
              <Suspense fallback={<p role="status">Loading optimization results…</p>}>
                <DashboardView baseline={baseline} optimization={optimization} />
              </Suspense>
            )}
          </div>

          <div className="lg:col-span-4 xl:col-span-3">
            <ControlSidebar
              disabled={!preprocessed || isParsing}
              isOptimizing={isOptimizing}
              costWeight={costWeight}
              onCostWeightChange={setCostWeight}
              generations={generations}
              onGenerationsChange={setGenerations}
              populationSize={populationSize}
              onPopulationSizeChange={setPopulationSize}
              onRunOptimization={handleRunOptimization}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
