// Gemini, solo para tareas administrativas. Los términos de Google prohíben
// usarlo en la práctica clínica: nada de historias, notas, fórmulas ni imágenes.
// Y con el plan gratis, lo enviado puede usarse para mejorar sus productos: lo
// que se mande pasa antes por mask.ts.
//   GEMINI_API_KEY  obligatoria; sin ella la app funciona solo con reglas
//   GEMINI_MODEL    opcional
export const aiEnabled = () => !!process.env.GEMINI_API_KEY;

/** Pide una respuesta con forma de JSON. Devuelve null ante cualquier fallo: quien llama sigue sin IA. */
export async function askGemini(prompt: string, schema: object): Promise<unknown> {
    const key = process.env.GEMINI_API_KEY;
    if (!key) return null;
    const base = process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com", model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const send = (generationConfig: object) => fetch(`${base}/v1beta/models/${model}:generateContent`, {
        method: "POST", signal: AbortSignal.timeout(9_000),
        headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig })
    });
    try {
        let res = await send({ responseFormat: { text: { mimeType: "application/json", schema } } });
        // Google documenta dos formas de pedir JSON; si una no se admite, va la otra
        if (res.status === 400) res = await send({ responseMimeType: "application/json", responseSchema: schema });
        if (!res.ok) { console.error(`Gemini respondió ${res.status}`); return null; }
        const data = await res.json();
        const text = (data?.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? "").join("");
        return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
    } catch (error) {
        console.error("Gemini no respondió:", error instanceof Error ? error.name : "error");
        return null;
    }
}
