  // ---------------------------------------------------------------- common
  // What the engine and the makers of models share: how a model's numbers are written down.

  const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
  const bytes = (s) => {
    const text = atob(s), out = new Uint8Array(text.length)
    for (let i = 0; i < out.length; i++) out[i] = text.charCodeAt(i)
    return out
  }
  const shorts = (s) => new Int16Array(bytes(s).buffer)
  /** Whole numbers of 1/k, or numbers already read. */
  const floats = (s, k = 8192) => {
    if (typeof s !== 'string') return s
    const from = shorts(s), out = new Float32Array(from.length)
    for (let i = 0; i < out.length; i++) out[i] = from[i] / k
    return out
  }
