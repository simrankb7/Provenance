# Provenance

**Your Imagination. Your Museum.**

*Somewhere between memory and imagination lies a museum of things that never existed.*

![Provenance Homepage](docs/media/homepage.png)

## About Provenance

Every imagination is unique. We dream of impossible places, invent extraordinary objects, and imagine stories that have never been told.

**Provenance** is an interactive, AI-powered museum that gives those ideas a place to exist.

Visitors can imagine fictional artifacts, uncover their stories with an AI curator, and build personalized collections inside an immersive 3D museum.

Rather than ending with a generated response, Provenance transforms creativity into an experience that can be explored, preserved, and revisited.

## Features

- **AI Curator** - Transform imaginative prompts into fictional artifacts with unique names, descriptions, and histories.
- **Artifact Creation** - Bring imagined objects to life through AI-assisted storytelling and image generation.
- **Interactive 3D Museum** - Explore your personal museum and discover your creations in an immersive environment.
- **Personal Collections** - Create, organize, and manage museums and exhibits.
- **Automatic Saving** - Preserve creations and return to them across sessions.
- **Archive and Restore** - Archive collections and restore them whenever inspiration returns.
- **Hybrid AI Inference** - Prioritize on-device text generation with Gemini Nano on supported Chrome devices, with cloud fallback through Firebase AI Logic.

## Hybrid AI Architecture

Provenance uses **Firebase AI Logic** to integrate generative AI into an interactive creative environment.

The AI curator offers three selectable text inference modes:

- **On-Device Only** - Uses Gemini Nano 4 in compatible Chrome browsers without cloud fallback.
- **Cloud Only** - Uses a cloud-hosted Gemini model for text generation.
- **Hybrid** - Prioritizes on-device inference with Gemini Nano 4, automatically falling back to cloud inference when needed.

This flexibility allows users to choose how AI powers their creative experience. Dedicated cloud-based image generation complements these capabilities by bringing imagined artifacts to life visually.

Firebase Authentication, Cloud Firestore, Firebase Storage, and Firebase App Check support the full application.

![Provenance Hybrid AI Architecture](docs/media/hybrid-architecture.png)

## Built With

| Category | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| 3D Experience | Three.js, React Three Fiber |
| Generative AI | Firebase AI Logic, Gemini Nano, Gemini cloud models |
| Authentication | Firebase Authentication |
| Database | Cloud Firestore |
| Storage | Firebase Storage |
| Security | Firebase App Check |
| Styling | CSS |

## Getting Started

### Prerequisites

- **Node.js and npm**
- **Google Chrome**
- **Firebase project** - Required for the full AI-powered experience.
- **Gemini Nano** - Required to test on-device inference. Chrome's built-in model must be enabled, downloaded, and available. Cloud-only inference can run without it.

### Installation

Clone the repository:

```bash
git clone https://github.com/simrankb7/Provenance.git
cd Provenance
```

Install dependencies:

```bash
npm install
```

### Run the Public Demo

The public demo provides an introduction to Provenance without requiring Firebase credentials, user registration, or live AI requests.

It uses prepared sample exhibits and browser-local persistence to demonstrate the museum experience.

```bash
npm run dev -- --mode demo
```

Open the local address displayed in your terminal.

### Run the Full Application

Configure your Firebase environment variables in your local `.env` file. Refer to [`.env.example`](.env.example) for the required configuration variables.

The full application uses Firebase Authentication, Cloud Firestore, Firebase Storage, Firebase App Check, and Firebase AI Logic.

Start the development server:

```bash
npm run dev
```

Open the local address displayed in your terminal.

For on-device text generation, use a compatible version of Chrome with Gemini Nano enabled and available. 

Cloud-based AI features may require billing and can incur usage charges.

### Additional Firebase Configuration

- **Firebase Security Rules:** The repository includes Firestore ([`firestore.rules`](./firestore.rules)) and Storage ([`storage.rules`](./storage.rules)) security rules. Deploy these rules to your Firebase project before testing cloud persistence and artwork uploads.
- **Firebase App Check:** When enforcement is enabled, local development requires valid App Check attestation, typically through a registered debug token. Register the token in the Firebase Console and keep it private.
- **Firebase Storage CORS:** Configure CORS for your Storage bucket if generated artwork encounters cross-origin loading errors.

These configurations are not required for the public demo.

## The Vision

Provenance explores a simple idea: what if the things we imagine could have stories, histories, and a place to belong?

A museum doesn't have to preserve only what once existed.

It can also preserve what someone dared to imagine.

---

**Provenance - Your Imagination. Your Museum.**
