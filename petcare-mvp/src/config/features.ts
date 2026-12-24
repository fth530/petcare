/**
 * Reading vaccine cards and vet documents with AI.
 *
 * Off for now: Gemini runs on Google's free tier, where Google may use what is sent to improve its
 * products, and a vet document can show the owner's name, phone or address. Turn it back on once
 * the key is on the paid tier: set EXPO_PUBLIC_DOCUMENT_AI=on for the build and the DOCUMENT_AI=on
 * secret for the gemini-proxy function (the server refuses documents without it).
 */
export function isDocumentAiEnabled(): boolean {
  return (process.env.EXPO_PUBLIC_DOCUMENT_AI ?? '').trim().toLowerCase() === 'on';
}
