# Harborview Title & Underwriting Services

[Live Demo](https://ryzenrover.github.io/underwriting-triage-demo/)

Artificial Intelligence Underwriting Intake and Exception Triage Assistant.

This is a synthetic demonstration console for Harborview Title & Underwriting Services. All data is 100% synthetic: fictional files, parcel identifiers, and `@harborview-example.com` addresses only. No approvals or messages are sent automatically, and the application needs no Application Programming Interface keys or other configuration.

## Run locally

```bash
python3 -m http.server 4173 --bind 127.0.0.1
```

Open `http://127.0.0.1:4173`.

## Validate the triage engine

```bash
npm test
```

The live validation suite scores Schema Completeness, Risk Tier Accuracy, Zero Fabricated Facts, and Guardrail Adherence across underwriting cases `UW-01` through `UW-10`.

## GitHub Pages

Pushes to `main` publish the static site to GitHub Pages at [https://ryzenrover.github.io/underwriting-triage-demo/](https://ryzenrover.github.io/underwriting-triage-demo/). Asset references use relative paths so the console loads correctly under the `/underwriting-triage-demo/` subpath.
