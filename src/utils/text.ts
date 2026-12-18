const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  apos: "'",
  quot: '"',
  lt: '<',
  gt: '>',
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  times: '×',
  divide: '÷',
  plusmn: '±',
  copy: '©',
  reg: '®',
  trade: '™',
  euro: '€',
  pound: '£',
  yen: '¥',
  cent: '¢',
  deg: '°',
  middot: '·',
  bull: '•',
  iexcl: '¡',
  iquest: '¿',
};

/**
 * Decodifica entidades HTML comuns retornadas por APIs musicais/Wikipedia
 * mantendo integralmente todos os caracteres especiais originais (+, ×, ÷, ?, !, &, /, $, etc.).
 */
export function decodeDisplayText(raw: string | null | undefined): string {
  if (raw == null) return '';
  let text = String(raw);
  if (!text) return '';

  // Decodifica até 2 passes para casos duplamente escapados (ex: &amp;amp;)
  for (let pass = 0; pass < 2; pass++) {
    const next = text
      .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
        const code = parseInt(hex, 16);
        return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : _;
      })
      .replace(/&#(\d+);/g, (_, dec) => {
        const code = parseInt(dec, 10);
        return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : _;
      })
      .replace(/&([a-z]+);/gi, (full, name: string) => {
        const mapped = NAMED_HTML_ENTITIES[name.toLowerCase()];
        return mapped !== undefined ? mapped : full;
      });
    if (next === text) break;
    text = next;
  }

  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Gera chave semântica segura para deduplicação/busca preservando nomes compostos apenas
 * por caracteres especiais (ex: "+", "×", "÷", "=", "-", "?", "!", "!!!") ou alfabetos não-latinos.
 */
export function safeSemanticKey(raw: string | null | undefined): string {
  const decoded = decodeDisplayText(raw);
  if (!decoded) return '';
  const asciiAlnum = decoded
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

  if (asciiAlnum.length > 0) {
    return asciiAlnum;
  }

  // Fallback para títulos/artistas compostos por símbolos especiais ou scripts não-latinos
  return decoded.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
}
