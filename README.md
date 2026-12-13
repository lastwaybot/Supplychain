# SupplyChainX

SupplyChainX turns uploaded order records into warehouse-to-store dispatch plans. It runs entirely in the browser using React 18 and JavaScript.

## Open the included build

Extract the ZIP and open a terminal in the `SupplyChainX` folder. With Python 3 installed, run:

```sh
python -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Open [http://127.0.0.1:8080](http://127.0.0.1:8080). The included build needs no package installation. Use the local URL so the browser can load the JavaScript modules and PDF worker.

## Run or rebuild from source

Use Node.js 22.12+ and npm.

```sh
npm ci
npm run dev
```

`npm run build` generates the static site in `dist`. Run `npm test` for the engine tests and `npm run lint` for code checks.

## Upload an order file

Supported extensions are `.csv`, `.xlsx`, `.xls`, `.pdf`, `.docx`, and `.json`. Use headers such as `Warehouse`, `Store`, `Quantity`, `cost_per_unit`, and `delivery_days`. Warehouse and store identify each route. Missing quantity defaults to 10 units and missing costs and times are estimated. PDF requires selectable text. Excel reads the first worksheet. JSON accepts an array of record objects, a top-level object with a record array, or a single record object.

Review the preprocessing report before setting cost and speed weights. After optimization, compare results with the sequential baseline, filter the dispatch table, or export the full plan as CSV.

The model uses up to six warehouses and twelve stores. It estimates warehouse capacity from historical quantity with a 15% buffer and scales the selected warehouse capacities if they would otherwise fall short of selected store demand. Costs and delivery times for routes without historical values are estimates. Cost figures use one currency per upload and the interface displays dollars.
