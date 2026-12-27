/** Firma dibujada en pantalla: PNG en data URL, con un límite de tamaño razonable. */
export const isSignature = (v: unknown): v is string =>
    typeof v === "string" && v.length < 200_000 && /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(v);
