/** Cloud image generation, storage upload, and cleanup operations. */

import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  ResponseModality
} from 'firebase/ai';

import {
  getStorage,
  ref,
  uploadString,
  getDownloadURL,
  deleteObject
} from 'firebase/storage';

import { app, auth } from './firebase';

import {
  assertSafeContent,
  FAMILY_SAFE_POLICY
} from './safety';

import { strictSafetySettings } from './aiLogic';

import type { CreationKind } from './displayRules';

/**
 * Generates cloud-based 2D artwork or concept images.
 *
 * Image generation is a paid-model operation.
 * The opt-in environment flag prevents accidental billed image-generation requests.
 */

export async function generateArtifactImage(args: {
  worldId: string;
  itemId: string;
  title: string;
  description: string;
  style: string;
  kind?: CreationKind;
}): Promise<string> {

  if (import.meta.env.VITE_PUBLIC_DEMO === 'true') {
    throw new Error('Cloud image generation is unavailable in the public demo.');
  }

  if (
    import.meta.env.VITE_ENABLE_PAID_IMAGE_GENERATION !==
    'true'
  ) {
    throw new Error(
      'AI images require a billed Firebase Blaze project. ' +
      'To opt in deliberately, set ' +
      'VITE_ENABLE_PAID_IMAGE_GENERATION=true ' +
      'in .env.local and restart Vite.'
    );
  }

  if (!app || !auth?.currentUser) {
    throw new Error(
      'Sign in to Firebase before generating ' +
      'and saving AI artwork.'
    );
  }

  if (!app.options.storageBucket) {
    throw new Error(
      'Firebase Storage bucket is not configured. ' +
      'Add VITE_FIREBASE_STORAGE_BUCKET ' +
      'to .env.local using the exact bucket name ' +
      'from Firebase Console > Storage, ' +
      'then restart Vite.'
    );
  }

  /* Validate Input */

  assertSafeContent(
    `${args.title}. ${args.description}`
  );

  const kind = args.kind ?? 'painting';

  const subject =
    kind === 'painting'
      ? 'a richly detailed museum painting'
      : 'a richly detailed illustrated imaginary ' +
      'artifact for a museum archival vitrine';

  const ai = getAI(app, {
    backend: new GoogleAIBackend()
  });

  const model = getGenerativeModel(ai, {
    model:
      import.meta.env.VITE_FIREBASE_IMAGE_MODEL ||
      'gemini-3.1-flash-lite-image',

    safetySettings: strictSafetySettings,

    generationConfig: {
      responseModalities: [
        ResponseModality.IMAGE
      ]
    }
  });

  const composition =
    kind === 'painting'
      ? 'Create a portrait-oriented museum painting composition (roughly 4:5), ' +
      'with the main subject safely within the central 85% of the canvas. ' +
      'Keep visual detail away from all edges to fit a tall display frame. ' +
      'Complete artwork and scenery only: no physical frame, mat, or museum wall.'
      : 'One central fictional artifact, completely visible, ' +
      'with generous empty margins so the object fits a tall display-case panel. ' +
      'Prefer a portrait composition (roughly 4:5), a neutral uncluttered backdrop, ' +
      'and no cropping. No display case, frame, pedestal, text, labels, ' +
      'additional objects, or decorative border.';

  const prompt = `
${FAMILY_SAFE_POLICY}

Generate ${subject}, fictional and family-friendly.

Artistic style: ${args.style}.
Title: ${args.title}.
Object details: ${args.description}.

${composition}

No text, watermarks or logos;
no nudity, gore or real-person likeness.
`;

  const result = await model.generateContent(
    prompt
  );

  const part = result.response
    .inlineDataParts()
    ?.find(
      p =>
        p.inlineData?.mimeType?.startsWith('image/')
    )
    ?.inlineData;

  if (
    !part?.data ||
    !part.mimeType ||
    ![
      'image/jpeg',
      'image/png'
    ].includes(part.mimeType)
  ) {
    throw new Error(
      'The image model returned no usable image ' +
      '(possibly due to safety filtering).'
    );
  }

  const extension =
    part.mimeType === 'image/jpeg'
      ? 'jpg'
      : 'png';

  const destination = ref(
    getStorage(app),
    `users/${auth.currentUser.uid}/` +
    `worlds/${args.worldId}/artifacts/` +
    `${args.itemId}-${Date.now()}.${extension}`
  );

  await uploadString(
    destination,
    part.data,
    'base64',
    {
      contentType: part.mimeType
    }
  );

  return getDownloadURL(destination);
}

/** Delete only a generated image under the signed-in owner's own world. */
export async function deleteGeneratedArtifactImage(imageUrl: string, worldId: string): Promise<void> {
  if (!app || !auth?.currentUser || !imageUrl) return;
  const file = ref(getStorage(app), imageUrl);
  const prefix = `users/${auth.currentUser.uid}/worlds/${worldId}/artifacts/`;
  if (!file.fullPath.startsWith(prefix)) {
    throw new Error('Cannot delete artwork outside your museum folder.');
  }
  await deleteObject(file);
}

/** Used after choosing one of several newly generated image variations. */
export async function deleteUnusedArtifactImages(
  urls: string[], chosenUrl: string, worldId: string
): Promise<void> {
  const unique = [...new Set(urls)].filter(url => url && url !== chosenUrl);
  const results = await Promise.allSettled(unique.map(url => deleteGeneratedArtifactImage(url, worldId)));
  const failed = results.filter(result => result.status === 'rejected');
  if (failed.length) console.warn(`[Museum] Could not remove ${failed.length} unused image(s).`);
}
